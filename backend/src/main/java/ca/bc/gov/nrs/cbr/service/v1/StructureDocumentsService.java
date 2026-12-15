package ca.bc.gov.nrs.cbr.service.v1;

import ca.bc.gov.nrs.cbr.configuration.DocumentTypes;
import ca.bc.gov.nrs.cbr.exception.AuditRecordLockedException;
import ca.bc.gov.nrs.cbr.exception.DocumentNotFoundException;
import ca.bc.gov.nrs.cbr.exception.FieldValidationException;
import ca.bc.gov.nrs.cbr.exception.StructureNotFoundException;
import ca.bc.gov.nrs.cbr.model.v1.CrossingStructureEntity;
import ca.bc.gov.nrs.cbr.model.v1.CrossingStructureFileDetailEntity;
import ca.bc.gov.nrs.cbr.model.v1.FileAttachmentTypeCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureInspectionEntity;
import ca.bc.gov.nrs.cbr.repository.v1.CrossingStructureFileDetailRepository;
import ca.bc.gov.nrs.cbr.repository.v1.CrossingStructureFileRepository;
import ca.bc.gov.nrs.cbr.repository.v1.CrossingStructureRepository;
import ca.bc.gov.nrs.cbr.repository.v1.FileAttachmentTypeCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureInspectionRepository;
import ca.bc.gov.nrs.cbr.security.LoggedUserHelper;
import ca.bc.gov.nrs.cbr.struct.v1.DocumentDetailsRequest;
import ca.bc.gov.nrs.cbr.struct.v1.DocumentFoldersResponse;
import ca.bc.gov.nrs.cbr.struct.v1.DocumentFoldersResponse.Folder;
import ca.bc.gov.nrs.cbr.struct.v1.DocumentUpdateRequest;
import ca.bc.gov.nrs.cbr.struct.v1.StructureDetailResponse.CodeValue;
import ca.bc.gov.nrs.cbr.struct.v1.StructureDocumentsResponse;
import ca.bc.gov.nrs.cbr.struct.v1.StructureDocumentsResponse.Document;
import ca.bc.gov.nrs.cbr.util.DocumentMediaTypes;
import jakarta.persistence.EntityManager;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.core.exception.SdkException;

/**
 * A structure's documents and photos — the structure page's Documents &amp; Photos tab, legacy's
 * {@code documentTab.jsp} fed by {@code FIND_FILE_DTLS_BY_STRCTRE} — and the file behind each.
 *
 * <p>Lists, opens, adds, edits and deletes them. Oracle holds what each document is and whose; its
 * file is in the object store at {@link ObjectStorageService#fileKey}, and only there: files added
 * before the move are copied into it by the {@code FILE_COPY} job, and their BLOBs are never read
 * here.
 */
@Service
public class StructureDocumentsService {

  /**
   * What may open in the browser. Anything else is sent as a plain download: the page opens files
   * from its own origin, where an uploaded HTML or SVG file could run script.
   */
  private static final Set<MediaType> SHOWN_INLINE = Set.of(
      MediaType.IMAGE_JPEG, MediaType.IMAGE_PNG, MediaType.IMAGE_GIF, MediaType.APPLICATION_PDF);

  private static final Logger log = LoggerFactory.getLogger(StructureDocumentsService.class);

  /** Legacy's {@code max-file-storage-size} preference, 10 MB — here for every file, JPEGs too. */
  public static final long MAX_FILE_BYTES = 10L * 1024 * 1024;
  /** {@code FILENAME VARCHAR2(255 BYTE)}. */
  private static final int NAME_MAX = 255;
  /** {@code DESCRIPTION VARCHAR2(2000 BYTE)}. */
  private static final int TEXT_MAX = 2000;
  /** The type whose file must be described — legacy's {@code FileAttachment.OTHER_CODE}. */
  private static final String OTHER = "OTH";
  private static final String PDF = "PDF";
  /** The extensions shown as photos — on tiles, first in a folder — and given a thumbnail. */
  private static final Set<String> PHOTOS = Set.of("JPG", "JPEG", "PNG", "GIF");
  private static final String TYPE = "attachmentTypeCode";
  private static final String DESCRIPTION = "description";
  static final String NOT_STORED = "The file could not be stored. Try again shortly.";
  /**
   * How an inspection's audit record's description starts — what marks it as one, it being of
   * type Other like any document. Reserved: no one else's description may start so.
   */
  public static final String AUDIT_RECORD = "Audit record";
  private static final String RESERVED =
      "Descriptions starting \"" + AUDIT_RECORD + "\" are kept for inspection audit records.";

  private final CrossingStructureRepository structures;
  private final CrossingStructureFileDetailRepository details;
  private final CrossingStructureFileRepository files;
  private final FileAttachmentTypeCodeRepository attachmentTypes;
  private final StructureInspectionRepository inspections;
  private final DocumentTypes documentTypes;
  private final AttachmentTypeLists typeLists;
  private final LoggedUserHelper loggedUser;
  private final VirusScanner virusScanner;
  private final ObjectStorageService storage;
  private final DocumentThumbnails thumbnails;
  private final EntityManager entityManager;

  public StructureDocumentsService(
      CrossingStructureRepository structures,
      CrossingStructureFileDetailRepository details,
      CrossingStructureFileRepository files,
      FileAttachmentTypeCodeRepository attachmentTypes,
      StructureInspectionRepository inspections,
      DocumentTypes documentTypes,
      AttachmentTypeLists typeLists,
      LoggedUserHelper loggedUser,
      VirusScanner virusScanner,
      ObjectStorageService storage,
      DocumentThumbnails thumbnails,
      EntityManager entityManager) {
    this.structures = structures;
    this.details = details;
    this.files = files;
    this.attachmentTypes = attachmentTypes;
    this.inspections = inspections;
    this.documentTypes = documentTypes;
    this.typeLists = typeLists;
    this.loggedUser = loggedUser;
    this.virusScanner = virusScanner;
    this.storage = storage;
    this.thumbnails = thumbnails;
    this.entityManager = entityManager;
  }

  /**
   * One file, ready to send: its name, what it is, and whether the browser may show it.
   *
   * <p>Equality and {@code toString} by the file's contents rather than the array's identity, as a
   * record would otherwise have them; {@code toString} gives the size, not the bytes.
   */
  public record DocumentFile(
      String filename, MediaType mediaType, boolean inline, byte[] content) {

    @Override
    public boolean equals(Object other) {
      return other instanceof DocumentFile(
              String otherName, MediaType otherType, boolean otherInline, byte[] otherContent)
          && inline == otherInline
          && Objects.equals(filename, otherName)
          && Objects.equals(mediaType, otherType)
          && Arrays.equals(content, otherContent);
    }

    @Override
    public int hashCode() {
      return 31 * Objects.hash(filename, mediaType, inline) + Arrays.hashCode(content);
    }

    @Override
    public String toString() {
      return "DocumentFile[filename=" + filename + ", mediaType=" + mediaType + ", inline="
          + inline + ", content=" + (content == null ? "null" : content.length + " bytes") + "]";
    }
  }

  /**
   * The structure's documents in legacy's order — {@code INSPECTION_ID DESC} with Oracle's nulls
   * first, so the structure's own come first; then inspection date, then the newest file, then id.
   *
   * <p>Legacy inner-joins the attachment type, so a file whose code has no row would vanish there.
   * Here it stays, its code shown without a description.
   *
   * @throws StructureNotFoundException if there is no such structure
   */
  @Transactional(readOnly = true)
  public StructureDocumentsResponse findByStructure(long structureId) {
    if (!structures.existsById(structureId)) {
      throw new StructureNotFoundException(structureId);
    }
    List<CrossingStructureFileDetailEntity> rows = details.findByCrossingStructureId(structureId);

    Map<Long, LocalDate> inspectionDates = inspectionDates(rows);
    Map<String, String> typeDescriptions = typeDescriptions(rows);

    Comparator<CrossingStructureFileDetailEntity> legacyOrder = Comparator
        .comparing(CrossingStructureFileDetailEntity::getInspectionId,
            Comparator.nullsFirst(Comparator.<Long>reverseOrder()))
        .thenComparing(row -> inspectionDates.get(row.getInspectionId()),
            Comparator.nullsFirst(Comparator.<LocalDate>reverseOrder()))
        .thenComparing(CrossingStructureFileDetailEntity::getFileCreateDate,
            Comparator.nullsFirst(Comparator.<LocalDateTime>reverseOrder()))
        .thenComparing(CrossingStructureFileDetailEntity::getFileId);

    return new StructureDocumentsResponse(rows.stream()
        .sorted(legacyOrder)
        .map(row -> document(row, inspectionDates, typeDescriptions))
        .toList());
  }

  private static Document document(CrossingStructureFileDetailEntity row,
      Map<Long, LocalDate> inspectionDates, Map<String, String> typeDescriptions) {
    String type = row.getFileAttachmentTypeCode();
    return new Document(
        String.valueOf(row.getFileId()),
        row.getInspectionId() == null ? null : String.valueOf(row.getInspectionId()),
        inspectionDates.get(row.getInspectionId()),
        type == null ? CodeValue.NONE : new CodeValue(type, typeDescriptions.get(type)),
        row.getFileCreateDate() == null ? null : row.getFileCreateDate().toLocalDate(),
        row.getEfileExtensionCode(),
        row.getDescription(),
        row.getFilename(),
        isAuditRecord(row),
        row.getEntryTimestamp() == null ? null : row.getEntryTimestamp().toLocalDate());
  }

  /** Whether it is an inspection's audit record: Other, described as one. */
  static boolean isAuditRecord(CrossingStructureFileDetailEntity row) {
    return OTHER.equals(row.getFileAttachmentTypeCode()) && reserved(row.getDescription());
  }

  private static boolean reserved(String description) {
    return description != null && description.strip().toLowerCase(Locale.ROOT)
        .startsWith(AUDIT_RECORD.toLowerCase(Locale.ROOT));
  }

  /**
   * The tab's folders: one for each inspection with files to show, newest first (undated ones,
   * still being written, before them), then the structure's own — each with how many photos and
   * other files it shows and when one was last added.
   *
   * <p>Files made before 1 January of the year the superstructure was installed are left out unless
   * {@code includeBeforeInstall}, and counted either way; a folder left with nothing is not listed.
   *
   * @throws StructureNotFoundException if there is no such structure
   */
  @Transactional(readOnly = true)
  public DocumentFoldersResponse folders(long structureId, boolean includeBeforeInstall) {
    CrossingStructureEntity structure = structures.findById(structureId)
        .orElseThrow(() -> new StructureNotFoundException(structureId));
    List<CrossingStructureFileDetailEntity> rows = details.findByCrossingStructureId(structureId);
    Predicate<CrossingStructureFileDetailEntity> early =
        row -> beforeInstall(row, structure.getYearBuilt());
    long hidden = rows.stream().filter(early).count();
    List<CrossingStructureFileDetailEntity> shown =
        includeBeforeInstall ? rows : rows.stream().filter(early.negate()).toList();
    Map<Long, LocalDate> inspectionDates = inspectionDates(shown);

    Map<String, List<CrossingStructureFileDetailEntity>> byFolder = shown.stream()
        .collect(Collectors.groupingBy(StructureDocumentsService::folderKey, LinkedHashMap::new,
            Collectors.toList()));
    Comparator<Folder> order = Comparator
        .comparing((Folder folder) -> DocumentFoldersResponse.STRUCTURE.equals(folder.key()))
        .thenComparing(Folder::inspectionDate,
            Comparator.nullsFirst(Comparator.<LocalDate>reverseOrder()))
        .thenComparing(folder -> folder.inspectionId() == null
            ? 0L : Long.parseLong(folder.inspectionId()), Comparator.reverseOrder());
    List<Folder> folders = byFolder.entrySet().stream()
        .map(entry -> {
          List<CrossingStructureFileDetailEntity> inFolder = entry.getValue();
          Long inspectionId = inFolder.getFirst().getInspectionId();
          int photos = (int) inFolder.stream().filter(StructureDocumentsService::isPhoto).count();
          return new Folder(
              entry.getKey(),
              inspectionId == null ? null : String.valueOf(inspectionId),
              inspectionDates.get(inspectionId),
              photos,
              inFolder.size() - photos,
              inFolder.stream()
                  .map(CrossingStructureFileDetailEntity::getEntryTimestamp)
                  .filter(Objects::nonNull)
                  .max(Comparator.naturalOrder())
                  .map(LocalDateTime::toLocalDate)
                  .orElse(null));
        })
        .sorted(order)
        .toList();
    return new DocumentFoldersResponse(folders, hidden);
  }

  /**
   * One folder's files, all of them — {@value DocumentFoldersResponse#STRUCTURE} for the structure's
   * own, or an inspection's id — photos first, then the other files, each in the order they were
   * added. Files from before the superstructure as {@link #folders}. A folder with nothing to show,
   * or no such folder, has none.
   *
   * <p>The whole folder at once: the tab shows every tile from the start, and each fetches its
   * thumbnail only as it scrolls into view, so the list itself — text — is all this sends.
   *
   * @throws StructureNotFoundException if there is no such structure
   */
  @Transactional(readOnly = true)
  public StructureDocumentsResponse folderFiles(long structureId, String folder,
      boolean includeBeforeInstall) {
    CrossingStructureEntity structure = structures.findById(structureId)
        .orElseThrow(() -> new StructureNotFoundException(structureId));
    if (!isFolderKey(folder)) {
      return new StructureDocumentsResponse(List.of());
    }
    Long inspectionId = inspectionOf(folder);
    List<CrossingStructureFileDetailEntity> rows = details.findByCrossingStructureId(structureId)
        .stream()
        .filter(row -> Objects.equals(row.getInspectionId(), inspectionId))
        .filter(row -> includeBeforeInstall || !beforeInstall(row, structure.getYearBuilt()))
        .sorted(Comparator
            .comparing((CrossingStructureFileDetailEntity row) -> !isPhoto(row))
            .thenComparing(CrossingStructureFileDetailEntity::getFileId))
        .toList();
    Map<Long, LocalDate> inspectionDates = inspectionDates(rows);
    Map<String, String> typeDescriptions = typeDescriptions(rows);
    return new StructureDocumentsResponse(
        rows.stream().map(row -> document(row, inspectionDates, typeDescriptions)).toList());
  }

  /**
   * A photo's thumbnail for its tile: a small JPEG, made from the photo the first time it is asked
   * for and kept in the object store at {@link ObjectStorageService#thumbnailKey}, so each is made
   * once. A store that will not keep it is logged, and the thumbnail is sent all the same.
   *
   * @throws DocumentNotFoundException if the structure has no such document, it is not a photo, or
   *     its file is missing or cannot be read as an image
   */
  @Transactional(readOnly = true)
  public DocumentFile thumbnail(long structureId, long fileId) {
    CrossingStructureFileDetailEntity detail = details.findById(fileId)
        .filter(found -> Objects.equals(found.getCrossingStructureId(), structureId))
        .filter(StructureDocumentsService::isPhoto)
        .orElseThrow(() -> new DocumentNotFoundException(structureId, fileId));
    String name = "thumbnail-" + fileId + ".jpg";
    String key = ObjectStorageService.thumbnailKey(fileId);
    Optional<byte[]> kept = storage.getObjectBytesIfPresent(key);
    if (kept.isPresent()) {
      return new DocumentFile(name, MediaType.IMAGE_JPEG, true, kept.get());
    }
    byte[] made = storage.getObjectBytesIfPresent(ObjectStorageService.fileKey(fileId))
        .flatMap(thumbnails::thumbnail)
        .orElseThrow(() -> new DocumentNotFoundException(structureId, fileId));
    try {
      storage.putObject(key, MediaType.IMAGE_JPEG_VALUE, made);
    } catch (SdkException failed) {
      log.warn("Could not keep the thumbnail of document {}", detail.getFileId(), failed);
    }
    return new DocumentFile(name, MediaType.IMAGE_JPEG, true, made);
  }

  /** The folder a file is in: the structure's own, or its inspection's id. */
  private static String folderKey(CrossingStructureFileDetailEntity row) {
    return row.getInspectionId() == null
        ? DocumentFoldersResponse.STRUCTURE
        : String.valueOf(row.getInspectionId());
  }

  /** Whether the key names a folder: the structure's own, or a number, an inspection's id. */
  private static boolean isFolderKey(String folder) {
    return DocumentFoldersResponse.STRUCTURE.equals(folder)
        || (folder != null && folder.matches("\\d{1,18}"));
  }

  /** The inspection a folder key names, or null for the structure's own. */
  private static Long inspectionOf(String folder) {
    return DocumentFoldersResponse.STRUCTURE.equals(folder) ? null : Long.valueOf(folder);
  }

  private static boolean isPhoto(CrossingStructureFileDetailEntity row) {
    String extension = row.getEfileExtensionCode();
    if (extension == null && row.getFilename() != null) {
      extension = extension(row.getFilename());
    }
    return extension != null && PHOTOS.contains(extension.toUpperCase(Locale.ROOT));
  }

  /** Made before 1 January of the year the superstructure was installed. */
  private static boolean beforeInstall(CrossingStructureFileDetailEntity row, Integer yearBuilt) {
    return yearBuilt != null && row.getFileCreateDate() != null
        && row.getFileCreateDate().toLocalDate().isBefore(LocalDate.of(yearBuilt, 1, 1));
  }

  private Map<Long, LocalDate> inspectionDates(List<CrossingStructureFileDetailEntity> rows) {
    return inspections
        .findAllById(rows.stream()
            .map(CrossingStructureFileDetailEntity::getInspectionId)
            .filter(Objects::nonNull)
            .distinct()
            .toList())
        .stream()
        .filter(inspection -> inspection.getInspectionDate() != null)
        .collect(Collectors.toMap(
            StructureInspectionEntity::getInspectionId,
            StructureInspectionEntity::getInspectionDate));
  }

  private Map<String, String> typeDescriptions(List<CrossingStructureFileDetailEntity> rows) {
    return attachmentTypes
        .findAllById(rows.stream()
            .map(CrossingStructureFileDetailEntity::getFileAttachmentTypeCode)
            .filter(Objects::nonNull)
            .distinct()
            .toList())
        .stream()
        .collect(Collectors.toMap(
            FileAttachmentTypeCodeEntity::getFileAttachmentTypeCode,
            FileAttachmentTypeCodeEntity::getDescription));
  }

  /**
   * One file's bytes, found only through the structure it belongs to, from the object store alone.
   *
   * <p>A missing object is a document not found; the store failing otherwise is an error, not a
   * missing file.
   *
   * <p>The type is read from the file's name, then its extension code; legacy sent its MIME type
   * code, a ten-character code rather than a media type.
   *
   * @throws DocumentNotFoundException if the structure has no such document, or the store has no
   *     object for it
   */
  @Transactional(readOnly = true)
  public DocumentFile file(long structureId, long fileId) {
    CrossingStructureFileDetailEntity detail = details.findById(fileId)
        .filter(found -> Objects.equals(found.getCrossingStructureId(), structureId))
        .orElseThrow(() -> new DocumentNotFoundException(structureId, fileId));
    byte[] content = storage.getObjectBytesIfPresent(ObjectStorageService.fileKey(fileId))
        .orElseThrow(() -> {
          log.warn("Document {} of structure {} has no object", fileId, structureId);
          return new DocumentNotFoundException(structureId, fileId);
        });

    MediaType mediaType = mediaType(detail);
    boolean inline = SHOWN_INLINE.contains(mediaType);
    return new DocumentFile(
        detail.getFilename() == null ? "document-" + fileId : detail.getFilename(),
        inline ? mediaType : MediaType.APPLICATION_OCTET_STREAM,
        inline,
        content);
  }

  /**
   * Adds one file to the structure — legacy's Add on the Documents &amp; Photos tab
   * ({@code UploadAction}, {@code CBR.INSERT_FILE_ATTACHMENT_DETAIL} and
   * {@code SET_FILE_ATTACHMENT}): the structure's own from its page, no inspection, as legacy's tab
   * adds; from an inspection's page, the inspection's, as legacy's uploader is called with it.
   *
   * <p>The file comes with its details: a type ("Photo View"), the date it was made, and a
   * description, required for Other. At most 10 MB and of an extension {@link DocumentTypes}
   * accepts, its name at most 255 bytes. The extension is stored as both its extension code and its
   * MIME type code, as legacy's rows hold them; neither is checked against
   * {@code FILE_MIME_TYPE_XREF} any more. JPEGs are stored as sent; legacy re-encoded them to a
   * fixed width.
   *
   * <p>Once its details pass, the file is scanned for viruses, and refused on the {@code file} field
   * when it is infected or the scanner cannot check it — before anything is stored. The bytes
   * scanned are the bytes stored.
   *
   * <p>The rows are written first — the details, and an empty BLOB for the file row legacy's schema
   * requires — then the file is put in the object store at its id's key, all in one transaction:
   * a put that fails undoes the rows, and rows that fail to commit delete the object.
   *
   * <p>One file a call: the page sends legacy's batch of up to fifteen one at a time, so a request
   * stays under the frontend WAF's body limit. As legacy, which committed file by file, a batch can
   * therefore be partly stored; the page keeps the files that were not.
   *
   * @param inspectionId the inspection it was added from, or null from the structure page
   * @return the new document's id
   * @throws StructureNotFoundException if there is no such structure
   * @throws FieldValidationException   with a message for each field at fault, keyed {@code file},
   *     {@code attachmentTypeCode}, {@code createdDate} or {@code description}
   */
  @Transactional
  public String upload(long structureId, Long inspectionId, MultipartFile part,
      DocumentDetailsRequest request) {
    if (!structures.existsById(structureId)) {
      throw new StructureNotFoundException(structureId);
    }
    String extension = validateUpload(part, request);
    byte[] content = bytes(part);
    virusScanner.refusal(content).ifPresent(refusal -> {
      // Not the refusal's text: it carries clamd's reply about the uploaded bytes.
      log.warn("Refused a document for structure {} on its virus scan", structureId);
      throw new FieldValidationException("Document cannot be added", Map.of("file", refusal));
    });

    String user = loggedUser.getLoggedUserId();
    LocalDateTime now = LocalDateTime.now(ZoneId.systemDefault());
    String name = part.getOriginalFilename().trim();
    CrossingStructureFileDetailEntity detail = CrossingStructureFileDetailEntity.builder()
        .crossingStructureId(structureId)
        .inspectionId(inspectionId)
        .filename(name)
        .fileCreateDate(request.createdDate().atStartOfDay())
        .efileExtensionCode(extension)
        .fileMimeTypeCode(extension)
        .fileAttachmentTypeCode(trimmed(request.attachmentTypeCode()))
        .description(trimmed(request.description()))
        .entryUserid(user)
        .entryTimestamp(now)
        .updateUserid(user)
        .updateTimestamp(now)
        .build();
    try {
      store(detail, content);
    } catch (SdkException failed) {
      log.error("Could not store document {} of structure {}", detail.getFileId(), structureId,
          failed);
      throw new FieldValidationException("Document cannot be added",
          Map.of("file", NOT_STORED));
    }
    // Ids only: the file name is the browser's, and could carry line breaks into the log.
    log.info("Added document {} to structure {}", detail.getFileId(), structureId);
    return String.valueOf(detail.getFileId());
  }

  /**
   * Stores an inspection's audit record ({@link InspectionAuditRecorder}): its report PDF as one of
   * its documents, of type Other, described as an audit record — so it is never edited or deleted.
   * Made by CBR, not uploaded, so not scanned for viruses.
   *
   * @param description starting {@link #AUDIT_RECORD}
   * @return the new document's id
   * @throws SdkException when the object store refuses it, the rows then rolled back
   */
  @Transactional
  public long addAuditRecord(long structureId, long inspectionId, String filename,
      String description, byte[] pdf) {
    String user = loggedUser.getLoggedUserId();
    LocalDateTime now = LocalDateTime.now(ZoneId.systemDefault());
    CrossingStructureFileDetailEntity detail = CrossingStructureFileDetailEntity.builder()
        .crossingStructureId(structureId)
        .inspectionId(inspectionId)
        .filename(filename)
        .fileCreateDate(now)
        .efileExtensionCode(PDF)
        .fileMimeTypeCode(PDF)
        .fileAttachmentTypeCode(OTHER)
        .description(description)
        .entryUserid(user)
        .entryTimestamp(now)
        .updateUserid(user)
        .updateTimestamp(now)
        .build();
    store(detail, pdf);
    return detail.getFileId();
  }

  /**
   * Writes the rows — the details, and an empty BLOB for the file row legacy's schema requires —
   * then puts the file in the object store at its id's key, in the caller's transaction: a put
   * that fails undoes the rows, and rows that fail to commit delete the object. The caller logs a
   * failed put, with what it was storing.
   */
  private void store(CrossingStructureFileDetailEntity detail, byte[] content) {
    entityManager.persist(detail);
    files.insertEmpty(detail.getFileId());
    String key = ObjectStorageService.fileKey(detail.getFileId());
    storage.putObject(key, mediaType(detail).toString(), content);
    storage.deleteOnRollback(key);
  }

  /**
   * Changes a document's type and description — legacy's edit in its viewer
   * ({@code CBR.UPDATE_FILE_ATTACHMENT_DETAIL}), with who changed it and when. The file, its name
   * and its date are kept. As legacy, a document an inspection brought is edited here too; an
   * audit record is not.
   *
   * @throws DocumentNotFoundException   if the structure has no such document
   * @throws AuditRecordLockedException  if it is an inspection's audit record
   * @throws FieldValidationException    with a message for each field at fault
   */
  @Transactional
  public void update(long structureId, long fileId, DocumentUpdateRequest request) {
    CrossingStructureFileDetailEntity detail = changeable(structureId, fileId);
    Map<String, String> errors = new LinkedHashMap<>();
    String extension = detail.getEfileExtensionCode() != null
        ? detail.getEfileExtensionCode()
        : extension(Objects.requireNonNullElse(detail.getFilename(), ""));
    checkDetails(errors, extension, detail.getFileAttachmentTypeCode(),
        request.attachmentTypeCode(), request.description());
    if (!errors.isEmpty()) {
      throw new FieldValidationException("Document cannot be saved", errors);
    }
    details.save(detail.toBuilder()
        .fileAttachmentTypeCode(trimmed(request.attachmentTypeCode()))
        .description(trimmed(request.description()))
        .updateUserid(loggedUser.getLoggedUserId())
        .updateTimestamp(LocalDateTime.now(ZoneId.systemDefault()))
        .build());
    log.info("Updated document {} of structure {}", fileId, structureId);
  }

  /**
   * Deletes a document and its file — legacy's delete icon ({@code CBR.DELETE_FILE_ATTACHMENT}):
   * the file row first, which the foreign key requires, then the details, then — once that commits
   * — the object. As legacy, a document an inspection brought is deleted here too; an audit
   * record is not.
   *
   * @throws DocumentNotFoundException   if the structure has no such document
   * @throws AuditRecordLockedException  if it is an inspection's audit record
   */
  @Transactional
  public void delete(long structureId, long fileId) {
    changeable(structureId, fileId);
    files.deleteByFileIdIn(List.of(fileId));
    details.deleteById(fileId);
    storage.deleteAfterCommit(List.of(
        ObjectStorageService.fileKey(fileId), ObjectStorageService.thumbnailKey(fileId)));
    log.info("Deleted document {} of structure {}", fileId, structureId);
  }

  /** The structure's document, once it is known not to be an audit record. */
  private CrossingStructureFileDetailEntity changeable(long structureId, long fileId) {
    CrossingStructureFileDetailEntity detail = details.findById(fileId)
        .filter(found -> Objects.equals(found.getCrossingStructureId(), structureId))
        .orElseThrow(() -> new DocumentNotFoundException(structureId, fileId));
    if (isAuditRecord(detail)) {
      throw new AuditRecordLockedException(fileId);
    }
    return detail;
  }

  /**
   * Checks the file and its details before anything is stored.
   *
   * @return the file's extension, upper case
   */
  private String validateUpload(MultipartFile part, DocumentDetailsRequest request) {
    Map<String, String> errors = new LinkedHashMap<>();
    String extension = checkFile(errors, part);
    if (request.createdDate() == null) {
      errors.put("createdDate", "Photo/Doc Created is required.");
    }
    checkDetails(errors, extension, null, request.attachmentTypeCode(), request.description());
    if (!errors.isEmpty()) {
      throw new FieldValidationException("Document cannot be added", errors);
    }
    return extension;
  }

  /**
   * One file's name, size and type.
   *
   * @return its extension, upper case, or null when it is refused
   */
  private String checkFile(Map<String, String> errors, MultipartFile part) {
    String key = "file";
    String name = part.getOriginalFilename() == null ? "" : part.getOriginalFilename().trim();
    if (name.isEmpty()) {
      errors.put(key, "The file has no name.");
      return null;
    }
    if (name.getBytes(StandardCharsets.UTF_8).length > NAME_MAX) {
      errors.put(key, "The file name can be at most " + NAME_MAX + " characters.");
      return null;
    }
    if (part.isEmpty()) {
      errors.put(key, name + " is empty.");
      return null;
    }
    if (part.getSize() > MAX_FILE_BYTES) {
      errors.put(key, name + " is larger than 10 MB.");
      return null;
    }
    String extension = extension(name);
    if (!documentTypes.isAllowed(extension)) {
      errors.put(key, extension == null
          ? name + " has no file type."
          : "Files of type ." + extension.toLowerCase(Locale.ROOT) + " cannot be added.");
      return null;
    }
    return extension;
  }

  /**
   * A type from the file's list — a PDF's Document Type, any other file's Photo View, see
   * {@link AttachmentTypeLists} — or the one it already has, and a description when it is Other —
   * not one an audit record's could be mistaken for.
   *
   * @param extension the file's, upper case; null when it has none
   * @param stored    the type the file has now, kept even if no list offers it; null on upload
   */
  private void checkDetails(Map<String, String> errors, String extension, String stored,
      String typeCode, String text) {
    String type = trimmed(typeCode);
    String description = trimmed(text);
    String list = AttachmentTypeLists.labelFor(extension);
    if (type == null) {
      errors.put(TYPE, list + " is required.");
    } else if (!type.equals(stored) && !typeLists.offers(extension, type)) {
      errors.put(TYPE, list + " is not one of the listed types.");
    }
    if (description == null) {
      if (OTHER.equals(type)) {
        errors.put(DESCRIPTION, "Description is required for this " + list + ".");
      }
    } else if (reserved(description)) {
      errors.put(DESCRIPTION, RESERVED);
    } else if (description.getBytes(StandardCharsets.UTF_8).length > TEXT_MAX) {
      // Bytes, because the column is declared in bytes and an accented character costs two.
      errors.put(DESCRIPTION, "Description can be at most " + TEXT_MAX + " characters.");
    }
  }

  /** The text after the last dot, upper case, as legacy's {@code EFILE_EXTENSION_CODE}. */
  private static String extension(String name) {
    int dot = name.lastIndexOf('.');
    return dot < 0 || dot == name.length() - 1
        ? null
        : name.substring(dot + 1).toUpperCase(Locale.ROOT);
  }

  private static byte[] bytes(MultipartFile part) {
    try {
      return part.getBytes();
    } catch (IOException unreadable) {
      throw new UncheckedIOException("Could not read " + part.getOriginalFilename(), unreadable);
    }
  }

  /** The value without surrounding spaces, or null when nothing is left. */
  private static String trimmed(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }

  private static MediaType mediaType(CrossingStructureFileDetailEntity detail) {
    return DocumentMediaTypes.of(detail.getFilename(), detail.getEfileExtensionCode());
  }
}
