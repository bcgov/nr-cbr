package ca.bc.gov.nrs.cbr.service.v1;

import ca.bc.gov.nrs.cbr.model.v1.FileAttachmentTypeCodeEntity;
import ca.bc.gov.nrs.cbr.repository.v1.FileAttachmentTypeCodeRepository;
import ca.bc.gov.nrs.cbr.struct.v1.AttachmentTypeCodesResponse;
import ca.bc.gov.nrs.cbr.struct.v1.CodeOptionResponse;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Which {@code THE.FILE_ATTACHMENT_TYPE_CODE} a file may be given, and in what order: a PDF's
 * "Document type", or any other file's "Photo view".
 *
 * <p>Every code lives in the one shared table; which list a code is in, and where, is held here,
 * as the business ordered them — not alphabetically, and not by a column legacy would not know.
 * A code shows only while the table has it current, so a list here may name a code an environment
 * has not been given yet. A current code listed in neither — legacy's own, say — is offered
 * nowhere, but a file that already has one keeps it when edited.
 */
@Component
public class AttachmentTypeLists {

  /** A photo's or a ZIP's: what it shows. */
  static final List<String> PHOTO_VIEWS = List.of(
      "ALB", "ARB", "LRSGN", "APBAR", "GRDRL", "BWALL", "DECK", "CRD", "CRU", "ABTLB", "ABTRB",
      "BRG", "STRID", "SUPER", "STRNG", "PIER", "ELVUP", "ELVDN", "CULIN", "CULOT", "CULFLR",
      "DEBRS", "RDBLK", "DRONE");

  /** A PDF's: what it is. {@code OTH} is also an inspection's audit record's type. */
  static final List<String> DOCUMENT_TYPES = List.of(
      "GAD", "STRD", "REC", "PORCAS", "CRPCAS", "LDEVAL", "PHOTO", "REPRX", "OTH");

  private static final String PDF = "PDF";

  private final FileAttachmentTypeCodeRepository codes;

  public AttachmentTypeLists(FileAttachmentTypeCodeRepository codes) {
    this.codes = codes;
  }

  /** Both lists, current codes only, each in its order. */
  public AttachmentTypeCodesResponse lists() {
    Map<String, String> current = current();
    return new AttachmentTypeCodesResponse(
        options(PHOTO_VIEWS, current), options(DOCUMENT_TYPES, current));
  }

  /**
   * Whether a file of this extension may be given this type: it is in the file's list and current.
   * A file of no known extension may be given any listed type; its file is refused anyway.
   */
  public boolean offers(String extension, String code) {
    if (code == null) {
      return false;
    }
    boolean listed = extension == null
        ? PHOTO_VIEWS.contains(code) || DOCUMENT_TYPES.contains(code)
        : listFor(extension).contains(code);
    return listed && current().containsKey(code);
  }

  /** A PDF's list, or any other file's. */
  static List<String> listFor(String extension) {
    return PDF.equalsIgnoreCase(extension) ? DOCUMENT_TYPES : PHOTO_VIEWS;
  }

  /** The list's name in a message: "Document Type" for a PDF, "Photo View" for any other file. */
  static String labelFor(String extension) {
    return PDF.equalsIgnoreCase(extension) ? "Document Type" : "Photo View";
  }

  private Map<String, String> current() {
    return codes.findAllCurrent().stream()
        .collect(Collectors.toMap(
            FileAttachmentTypeCodeEntity::getFileAttachmentTypeCode,
            entity -> Objects.requireNonNullElse(entity.getDescription(), ""),
            (first, second) -> first));
  }

  private static List<CodeOptionResponse> options(List<String> order, Map<String, String> current) {
    return order.stream()
        .filter(current::containsKey)
        .map(code -> new CodeOptionResponse(code, current.get(code)))
        .toList();
  }
}
