package ca.bc.gov.nrs.cbr.service.v1;

import ca.bc.gov.nrs.cbr.exception.FieldValidationException;
import ca.bc.gov.nrs.cbr.exception.InspectionLockedException;
import ca.bc.gov.nrs.cbr.exception.InspectionNotFoundException;
import ca.bc.gov.nrs.cbr.model.v1.InspectionReportStatusEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureInspectionEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureLoadRatingEntity;
import ca.bc.gov.nrs.cbr.repository.v1.CrossingStructureRepository;
import ca.bc.gov.nrs.cbr.repository.v1.InspectionReportStatusRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureInspectionRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureLoadRatingRepository;
import ca.bc.gov.nrs.cbr.security.LoggedUserHelper;
import ca.bc.gov.nrs.cbr.struct.v1.HazardsUpdateRequest;
import ca.bc.gov.nrs.cbr.struct.v1.InspectionCommentRequest;
import ca.bc.gov.nrs.cbr.struct.v1.InspectionRecordRequest;
import ca.bc.gov.nrs.cbr.struct.v1.InspectionUpdateRequest;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import ca.bc.gov.nrs.cbr.model.v1.StructureInspectionItemEntity;
import ca.bc.gov.nrs.cbr.repository.v1.StructureInspectionItemRepository;
import ca.bc.gov.nrs.cbr.struct.v1.ConditionUpdateRequest;
import ca.bc.gov.nrs.cbr.struct.v1.InspectionCreateRequest.Item;
import ca.bc.gov.nrs.cbr.struct.v1.InspectionFormResponse;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.server.ResponseStatusException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The inspection's own record, edited from its page — legacy's Inspection and Hydraulic Hazards
 * tabs on its update ({@code cbr-inspection-page.local.md} §2, §8), a card at a time. See
 * {@link #updateHazards} for the hazards; the Inspection tab's rules:
 *
 * <ul>
 *   <li>Date of Inspection, Inspector Name and Inspection Company Name are required past In
 *       Progress, or once given — legacy's {@code FRM.validate}: "X is required.";
 *   <li>the date is not in the future, and no other inspection of the structure is on it (offline
 *       ones aside);
 *   <li>the status moves between In Progress and Submitted here; Reviewed is an inspection
 *       reviewer's, through the review ({@link InspectionReviewService}); Rejected is an inspection
 *       reviewer's too, from In Progress or Submitted, here; out of Rejected only a P.Eng moves
 *       it, as legacy;
 *   <li>rejecting sets the structure's next planned routine inspection a year from today and its
 *       routine frequency to one year, as legacy's save at Rejected — once, on the change to
 *       Rejected, where legacy did it again at every save;
 *   <li>Detailed Inspection Recommended is a Level 2 user's to change;
 *   <li>refused once Reviewed or Accepted, as legacy disables its page then — here on the server
 *       too.
 * </ul>
 *
 * <p>A status change adds a row to the status history, as legacy's {@code INSERT_INSPECTION_STATUS}
 * — only when it changes.
 */
@Service
public class InspectionEditService {

  private static final Logger log = LoggerFactory.getLogger(InspectionEditService.class);

  private static final String IN_PROGRESS = "PRO";
  private static final String SUBMITTED = "SUB";
  private static final String REJECTED = "REJ";
  private static final String STATUS_FIELD = "statusCode";
  private static final String DATE_FIELD = "inspectionDate";
  private static final String LOCKED = "it can no longer be changed from its page";
  private static final Set<String> EDITABLE_STATUSES = Set.of(IN_PROGRESS, SUBMITTED);
  private static final Map<String, String> LOCKING_STATUSES =
      Map.of("RVD", "Reviewed", "ACC", "Accepted");
  private static final int NAME_MAX = 255;
  private static final int COMMENT_MAX = 4000;
  private static final int HAZARD_COMMENT_MAX = 2000;
  private static final long COST_MAX = 999_999L;
  /** {@code LOAD_RATING NUMBER(6)}. */
  private static final long RATING_MAX = 999_999L;
  private static final String YES = "Y";
  /** Legacy's Rejected schedule: the next routine inspection a year out, then yearly. */
  private static final int REJECTED_FREQUENCY_YEARS = 1;

  private final StructureInspectionRepository inspections;
  private final InspectionReportStatusRepository statuses;
  private final StructureInspectionItemRepository items;
  private final CrossingStructureRepository structures;
  private final InspectionFormService forms;
  private final LoggedUserHelper loggedUser;
  private final InspectionAuditRecorder audit;
  private final LoadRatingService loadRatings;
  private final StructureLoadRatingRepository ratings;
  private final InspectionReviewService reviews;

  @SuppressWarnings("java:S107") // One collaborator per part of the record it saves.
  public InspectionEditService(StructureInspectionRepository inspections,
      InspectionReportStatusRepository statuses, StructureInspectionItemRepository items,
      CrossingStructureRepository structures, InspectionFormService forms,
      LoggedUserHelper loggedUser, InspectionAuditRecorder audit, LoadRatingService loadRatings,
      StructureLoadRatingRepository ratings, InspectionReviewService reviews) {
    this.inspections = inspections;
    this.statuses = statuses;
    this.items = items;
    this.structures = structures;
    this.forms = forms;
    this.loggedUser = loggedUser;
    this.audit = audit;
    this.loadRatings = loadRatings;
    this.ratings = ratings;
    this.reviews = reviews;
  }

  /**
   * Saves the Inspection card: status, date, inspector, company, cost and Professional
   * Inspection Required. Once the inspection is Reviewed or Accepted, only its status — see
   * {@link #reopen}.
   *
   * @throws InspectionNotFoundException if there is no such inspection
   * @throws InspectionLockedException   once it is Reviewed or Accepted, unless the status moves
   *                                     back to In Progress or Submitted
   * @throws FieldValidationException    with a message for each field at fault
   */
  @Transactional
  public void update(long inspectionId, InspectionUpdateRequest request) {
    StructureInspectionEntity inspection = find(inspectionId);
    String current = statusOf(inspection);
    refuseDeleted(inspectionId, current);
    if (current != null && LOCKING_STATUSES.containsKey(current)) {
      reopen(inspection, current, upper(InspectionCreateValidator.trimmed(request.statusCode())));
      return;
    }
    InspectionUpdateRequest card = normalized(request);
    validate(inspection, current, card);

    String user = loggedUser.getLoggedUserId();
    LocalDateTime now = LocalDateTime.now(ZoneId.systemDefault());
    inspections.save(withCard(inspection.toBuilder(), card)
        .updateUserid(user)
        .updateTimestamp(now)
        .build());
    saveStatus(inspection, current, card.statusCode(), user, now);
    log.info("Updated inspection {}, status {}", inspectionId, card.statusCode());
    audit.afterCommit(inspectionId);
  }

  /** The card as sent, trimmed: the status in upper case, the names without spaces around them. */
  private static InspectionUpdateRequest normalized(InspectionUpdateRequest request) {
    return new InspectionUpdateRequest(
        upper(InspectionCreateValidator.trimmed(request.statusCode())),
        request.inspectionDate(),
        InspectionCreateValidator.trimmed(request.inspectorName()),
        InspectionCreateValidator.trimmed(request.inspectorCompanyName()),
        request.cost(),
        Boolean.TRUE.equals(request.professionalInspectionRequired()));
  }

  private static StructureInspectionEntity.StructureInspectionEntityBuilder withCard(
      StructureInspectionEntity.StructureInspectionEntityBuilder row,
      InspectionUpdateRequest card) {
    return row
        .inspectionDate(card.inspectionDate())
        .inspectorName(card.inspectorName())
        .inspectorCompanyName(card.inspectorCompanyName())
        .inspectionCost(card.cost())
        .pengInspectionReqInd(yesNo(card.professionalInspectionRequired()));
  }

  /**
   * A row in the status history when the status changes, and on the change to Rejected the
   * structure's next routine inspection a year out.
   */
  private void saveStatus(StructureInspectionEntity inspection, String current, String status,
      String user, LocalDateTime now) {
    long inspectionId = inspection.getInspectionId();
    if (!Objects.equals(status, current)) {
      statuses.save(InspectionReportStatusEntity.builder()
          .inspectionId(inspectionId)
          .inspectionReportStatusCode(status)
          .entryUserid(user)
          .entryTimestamp(now)
          .build());
      if (REJECTED.equals(status)) {
        structures.updateFromRejection(inspection.getCrossingStructureId(),
            now.toLocalDate().plusYears(REJECTED_FREQUENCY_YEARS),
            String.valueOf(REJECTED_FREQUENCY_YEARS), user);
      }
    }
  }

  /**
   * Saves the whole record — the page's Save inspection: the Inspection section, the inspector's
   * and the P.Eng's comments, the load rating, every Condition answer and the Hydraulic hazards,
   * together or not at all. Every fault on any tab is refused at once, each under its own field.
   * With a review — the acceptance dialog's Accept — the record is saved at the status it has, then
   * reviewed ({@link InspectionReviewService#review}), in the same transaction.
   *
   * <p>The load rating is the inspection's {@code STRUCTURE_LOAD_RATING} row, added, changed or
   * taken out; it counts as the structure's current rating only once the inspection is Reviewed.
   *
   * @throws InspectionNotFoundException if there is no such inspection
   * @throws InspectionLockedException   once it is Reviewed or Accepted — reopening goes through
   *                                     {@link #update}
   * @throws FieldValidationException    with a message for each field at fault, on any tab
   */
  @Transactional
  public void saveRecord(long inspectionId, InspectionRecordRequest request) {
    if (request.review() != null && !loggedUser.isInspectionReviewer()) {
      // The review endpoint's own gate, CbrAuthorities.REVIEW.
      throw new AccessDeniedException("Only an inspection reviewer can review an inspection.");
    }
    StructureInspectionEntity inspection = open(inspectionId);
    String current = statusOf(inspection);
    InspectionUpdateRequest card = normalized(request.inspection() == null
        ? new InspectionUpdateRequest(current, null, null, null, null, false)
        : request.inspection());
    String comment = InspectionCreateValidator.trimmed(request.inspectionComment());
    String pengComment = InspectionCreateValidator.trimmed(request.pengComment());
    HazardsUpdateRequest hazards = request.hazards() == null
        ? new HazardsUpdateRequest(null, null, null, false, false, false, false, false, null)
        : request.hazards();
    InspectionFormResponse form = forms.form(inspection.getCrossingStructureId());
    Set<String> groups = form.subsections().stream()
        .map(InspectionFormResponse.Subsection::code)
        .collect(Collectors.toSet());
    List<Item> sent = (request.condition() == null ? List.<Item>of() : request.condition())
        .stream()
        .filter(item -> InspectionCreateValidator.trimmed(item.answer()) != null
            || InspectionCreateValidator.trimmed(item.comment()) != null)
        .toList();

    Map<String, String> errors = new LinkedHashMap<>();
    cardErrors(errors, inspection, current, card);
    InspectionCreateValidator.tooLong(errors, "inspectionComment", "Inspector comments", comment,
        COMMENT_MAX);
    boolean peng = loggedUser.isPeng();
    String storedPeng = InspectionCreateValidator.trimmed(inspection.getPengComment());
    if (!Objects.equals(pengComment, storedPeng) && !peng) {
      errors.put("pengComment", "Only a P.Eng can change PEng comments.");
    }
    InspectionCreateValidator.tooLong(errors, "pengComment", "PEng comments", pengComment,
        COMMENT_MAX);
    Long rating = request.loadRating();
    if (rating != null && (rating < 0 || rating > RATING_MAX)) {
      errors.put("loadRating", "Load rating must be a whole number from 0 to " + RATING_MAX + ".");
    }
    sent.stream()
        .filter(item -> !groups.contains(item.subsectionCode()))
        .forEach(item -> errors.put(InspectionCreateValidator.itemKey(item),
            "This structure is not asked this question group."));
    errors.putAll(InspectionCreateValidator.itemErrors(
        sent.stream().filter(item -> groups.contains(item.subsectionCode())).toList(), form));
    hazardErrors(errors, hazards);
    if (!errors.isEmpty()) {
      throw new FieldValidationException("Inspection cannot be saved", errors);
    }

    String user = loggedUser.getLoggedUserId();
    LocalDateTime now = LocalDateTime.now(ZoneId.systemDefault());
    inspections.save(withHazards(withCard(inspection.toBuilder(), card), hazards)
        .inspectionComment(comment)
        .pengComment(peng ? pengComment : inspection.getPengComment())
        .updateUserid(user)
        .updateTimestamp(now)
        .build());
    saveStatus(inspection, current, card.statusCode(), user, now);
    Map<String, List<Item>> byGroup = sent.stream()
        .collect(Collectors.groupingBy(Item::subsectionCode));
    for (String group : groups) {
      writeGroup(inspectionId, group, byGroup.getOrDefault(group, List.of()), user, now);
    }
    saveLoadRating(inspection, rating, user, now);
    log.info("Saved the record of inspection {}, status {}", inspectionId, card.statusCode());
    audit.afterCommit(inspectionId);
    if (request.review() != null) {
      inspections.flush();
      reviews.review(inspectionId, request.review());
    }
  }

  /**
   * The inspection's load rating before its review: its {@code STRUCTURE_LOAD_RATING} row changed,
   * added, or taken out when the rating is cleared. The reason is the review's.
   */
  private void saveLoadRating(StructureInspectionEntity inspection, Long rating, String user,
      LocalDateTime now) {
    long inspectionId = inspection.getInspectionId();
    var stored = ratings.findByInspectionIdIn(List.of(inspectionId)).stream().findFirst();
    if (rating == null) {
      stored.ifPresent(ratings::delete);
      return;
    }
    BigDecimal value = BigDecimal.valueOf(rating);
    if (stored.isPresent() && stored.get().getLoadRating() != null
        && stored.get().getLoadRating().compareTo(value) == 0) {
      return;
    }
    ratings.save(stored
        .map(StructureLoadRatingEntity::toBuilder)
        .orElseGet(() -> StructureLoadRatingEntity.builder()
            .crossingStructureId(inspection.getCrossingStructureId())
            .inspectionId(inspectionId)
            .siteAtTimeOfLoadRating(inspection.getSiteAtTimeOfInspection())
            .entryUserid(user)
            .entryTimestamp(now))
        .loadRating(value)
        .updateUserid(user)
        .updateTimestamp(now)
        .build());
  }

  /**
   * Moves a Reviewed or Accepted inspection back to In Progress or Submitted, so it can be changed
   * and reviewed again. Any user who records inspections may (2026-11-10, a business request);
   * legacy allowed a P.Eng only.
   *
   * <p>Only the status is taken: the card's other fields are locked until it has moved, and old
   * reviewed inspections may lack fields now required, which must not stop a reopening.
   *
   * <p>As legacy's save does when an inspection leaves Reviewed ({@code InspectionAction:957-966},
   * {@code CBR.INSERT_INSPECTION_STATUS}, {@code CBR.UPDATE_CURRENT_LOAD_RATING}): the reviewer
   * and the P.Eng review date are cleared, a status row is added, and the structure's current
   * load rating is chosen again — this inspection's no longer counts. Load Rating Review
   * Required is left as it is: legacy's procedure sets it when this inspection held the current
   * rating, but the same save then wrote back the value the page had loaded. The schedule, repairs
   * and monitors the review set are left as they are, as legacy left them.
   *
   * @throws InspectionLockedException if the status stays Reviewed or Accepted
   * @throws FieldValidationException  if it moves anywhere but In Progress or Submitted
   */
  private void reopen(StructureInspectionEntity inspection, String current, String status) {
    long inspectionId = inspection.getInspectionId();
    if (status == null || LOCKING_STATUSES.containsKey(status)) {
      throw new InspectionLockedException(inspectionId, LOCKING_STATUSES.get(current), LOCKED);
    }
    if (!EDITABLE_STATUSES.contains(status)) {
      throw new FieldValidationException("Inspection cannot be saved", Map.of(STATUS_FIELD,
          "A " + LOCKING_STATUSES.get(current)
              + " inspection can only be moved back to In Progress or Submitted."));
    }
    String user = loggedUser.getLoggedUserId();
    LocalDateTime now = LocalDateTime.now(ZoneId.systemDefault());
    inspections.save(inspection.toBuilder()
        .inspectionReviewerId(null)
        .pengReviewerDate(null)
        .reviewCheckLevelCode(null)
        .checkerInitials(null)
        .checkDate(null)
        .updateUserid(user)
        .updateTimestamp(now)
        .build());
    statuses.save(InspectionReportStatusEntity.builder()
        .inspectionId(inspectionId)
        .inspectionReportStatusCode(status)
        .entryUserid(user)
        .entryTimestamp(now)
        .build());
    // The current rating is read through each inspection's latest status: the new row must be in.
    statuses.flush();
    Long structureId = inspection.getCrossingStructureId();
    structures.updateCurrentLoadRating(structureId, loadRatings.currentLoadRating(structureId)
        .map(StructureLoadRatingEntity::getLoadRating)
        .orElse(null), null);
    log.info("Inspection {} moved from {} back to {}", inspectionId, current, status);
    // An audit record either way: Submitted is recorded anyway, In Progress for a reopening.
    audit.reopenedAfterCommit(inspectionId);
  }

  /** Every reason the card cannot be saved, refused together. */
  private void validate(StructureInspectionEntity inspection, String current,
      InspectionUpdateRequest request) {
    Map<String, String> errors = new LinkedHashMap<>();
    cardErrors(errors, inspection, current, request);
    if (!errors.isEmpty()) {
      throw new FieldValidationException("Inspection cannot be saved", errors);
    }
  }

  /** The Inspection section's rules, each fault added to {@code errors}. */
  private void cardErrors(Map<String, String> errors, StructureInspectionEntity inspection,
      String current, InspectionUpdateRequest request) {
    String status = request.statusCode();
    checkStatus(errors, current, status);
    boolean pastInProgress = status != null && !IN_PROGRESS.equals(status);
    required(errors, DATE_FIELD, "Date of Inspection", request.inspectionDate(),
        pastInProgress || inspection.getInspectionDate() != null);
    required(errors, "inspectorName", "Inspector Name", request.inspectorName(),
        pastInProgress || inspection.getInspectorName() != null);
    required(errors, "inspectorCompanyName", "Inspection Company Name",
        request.inspectorCompanyName(),
        pastInProgress || inspection.getInspectorCompanyName() != null);
    checkDate(errors, inspection, request.inspectionDate());
    InspectionCreateValidator.tooLong(errors, "inspectorName", "Inspector Name",
        request.inspectorName(), NAME_MAX);
    InspectionCreateValidator.tooLong(errors, "inspectorCompanyName", "Inspection Company Name",
        request.inspectorCompanyName(), NAME_MAX);
    Long cost = request.cost();
    if (cost != null && (cost < 0 || cost > COST_MAX)) {
      errors.put("cost", "Cost of Inspection must be whole dollars from $0 to $999,999.");
    }
    boolean professional = Boolean.TRUE.equals(request.professionalInspectionRequired());
    boolean storedProfessional = YES.equals(inspection.getPengInspectionReqInd());
    if (professional != storedProfessional && !loggedUser.canDestroy()) {
      errors.put("professionalInspectionRequired",
          "Only Level 2 and up can change Detailed Inspection Recommended.");
    }
  }

  /**
   * Saves the inspector's comments.
   *
   * @throws InspectionNotFoundException if there is no such inspection
   * @throws InspectionLockedException   once it is Reviewed or Accepted
   * @throws FieldValidationException    when they are longer than 4000
   */
  @Transactional
  public void updateComment(long inspectionId, InspectionCommentRequest request) {
    StructureInspectionEntity inspection = open(inspectionId);
    String comment = InspectionCreateValidator.trimmed(request.comment());
    Map<String, String> errors = new LinkedHashMap<>();
    InspectionCreateValidator.tooLong(errors, "inspectionComment", "Inspector Comments",
        comment, COMMENT_MAX);
    if (!errors.isEmpty()) {
      throw new FieldValidationException("Inspector comments cannot be saved", errors);
    }
    inspections.save(inspection.toBuilder()
        .inspectionComment(comment)
        .updateUserid(loggedUser.getLoggedUserId())
        .updateTimestamp(LocalDateTime.now(ZoneId.systemDefault()))
        .build());
    log.info("Updated the comments of inspection {}", inspectionId);
    audit.afterCommit(inspectionId);
  }

  /**
   * Saves one Condition card — a question group's answers, at each span, pier and stringer — as
   * legacy's update does: an answer kept is updated, a new one added, one no longer sent (or sent
   * blank) taken out. The rules are Add Inspection's: each answer's, and legacy's stringer rules.
   *
   * @throws InspectionNotFoundException if there is no such inspection
   * @throws InspectionLockedException   once it is Reviewed or Accepted
   * @throws FieldValidationException    with a message for each answer at fault, keyed
   *     {@code items.DECK.Q1.span-12}, …
   */
  @Transactional
  public void updateCondition(long inspectionId, String subsectionCode,
      ConditionUpdateRequest request) {
    StructureInspectionEntity inspection = open(inspectionId);
    InspectionFormResponse form = forms.form(inspection.getCrossingStructureId());
    if (form.subsections().stream().noneMatch(group -> group.code().equals(subsectionCode))) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND,
          "This structure is not asked the question group " + subsectionCode + ".");
    }
    List<Item> sent = (request.items() == null ? List.<Item>of() : request.items()).stream()
        .filter(item -> InspectionCreateValidator.trimmed(item.answer()) != null
            || InspectionCreateValidator.trimmed(item.comment()) != null)
        .toList();
    Map<String, String> errors = new LinkedHashMap<>();
    sent.stream()
        .filter(item -> !subsectionCode.equals(item.subsectionCode()))
        .forEach(item -> errors.put(InspectionCreateValidator.itemKey(item),
            "This answer is not of this question group."));
    errors.putAll(InspectionCreateValidator.itemErrors(sent, form));
    if (!errors.isEmpty()) {
      throw new FieldValidationException("Condition cannot be saved", errors);
    }

    writeGroup(inspectionId, subsectionCode, sent, loggedUser.getLoggedUserId(),
        LocalDateTime.now(ZoneId.systemDefault()));
    log.info("Updated the {} answers of inspection {}", subsectionCode, inspectionId);
    audit.afterCommit(inspectionId);
  }

  /**
   * One question group's answers, as legacy's update writes them: an answer kept is updated, a new
   * one added, one no longer sent taken out.
   */
  private void writeGroup(long inspectionId, String subsectionCode, List<Item> sent, String user,
      LocalDateTime now) {
    Map<String, StructureInspectionItemEntity> stored = new LinkedHashMap<>();
    for (StructureInspectionItemEntity item :
        items.findByInspectionIdAndSubsectionCode(inspectionId, subsectionCode)) {
      stored.put(InspectionCreateValidator.itemKey(itemOf(item)), item);
    }
    for (Item item : sent) {
      StructureInspectionItemEntity kept = stored.remove(InspectionCreateValidator.itemKey(item));
      StructureInspectionItemEntity.StructureInspectionItemEntityBuilder row = kept == null
          ? StructureInspectionItemEntity.builder()
              .inspectionId(inspectionId)
              .subsectionCode(subsectionCode)
              .questionCode(item.questionCode())
              .forestServiceBridgeSpanId(item.spanId())
              .forestServiceBridgePierId(item.pierId())
              .stringerNumber(item.stringerNumber())
              .entryUserid(user)
              .entryTimestamp(now)
          : kept.toBuilder();
      items.save(row
          .answerValue(InspectionCreateValidator.trimmed(item.answer()))
          .itemComment(InspectionCreateValidator.trimmed(item.comment()))
          .updateUserid(user)
          .updateTimestamp(now)
          .build());
    }
    items.deleteAll(stored.values());
  }

  /** A stored answer as the request names one, for its key. */
  private static Item itemOf(StructureInspectionItemEntity item) {
    return new Item(item.getSubsectionCode(), item.getQuestionCode(),
        item.getForestServiceBridgeSpanId(), item.getForestServiceBridgePierId(),
        item.getStringerNumber(), item.getAnswerValue(), item.getItemComment());
  }

  /**
   * Saves the Hydraulic Hazards tab: the three water measurements — metres, to one decimal place,
   * from 0 to 99999.9, and optional at any status (UAT, "CBR Test Changes", 2026-11; legacy
   * required them past In Progress) — the five hazards, and their comments, at most 2000. Legacy's range
   * warnings stay warnings, on the page.
   *
   * @throws InspectionNotFoundException if there is no such inspection
   * @throws InspectionLockedException   once it is Reviewed or Accepted
   * @throws FieldValidationException    with a message for each field at fault
   */
  @Transactional
  public void updateHazards(long inspectionId, HazardsUpdateRequest request) {
    StructureInspectionEntity inspection = open(inspectionId);
    validateHazards(request);
    inspections.save(withHazards(inspection.toBuilder(), request)
        .updateUserid(loggedUser.getLoggedUserId())
        .updateTimestamp(LocalDateTime.now(ZoneId.systemDefault()))
        .build());
    log.info("Updated the hydraulic hazards of inspection {}", inspectionId);
    audit.afterCommit(inspectionId);
  }

  private static StructureInspectionEntity.StructureInspectionEntityBuilder withHazards(
      StructureInspectionEntity.StructureInspectionEntityBuilder row,
      HazardsUpdateRequest request) {
    return row
        .channelPwlDepth(request.presentWaterDepth())
        .channelPwlWidth(request.presentWaterWidth())
        .channelHwlClearance(request.highWaterClearance())
        .highWaterHazardInd(yesNo(request.highWater()))
        .debrisHazardInd(yesNo(request.debris()))
        .scourHazardInd(yesNo(request.scour()))
        .iceHazardInd(yesNo(request.ice()))
        .aggradationHazardInd(yesNo(request.aggradation()))
        .hazardComment(InspectionCreateValidator.trimmed(request.comment()));
  }

  private static void validateHazards(HazardsUpdateRequest request) {
    Map<String, String> errors = new LinkedHashMap<>();
    hazardErrors(errors, request);
    if (!errors.isEmpty()) {
      throw new FieldValidationException("Hydraulic hazards cannot be saved", errors);
    }
  }

  private static void hazardErrors(Map<String, String> errors, HazardsUpdateRequest request) {
    InspectionCreateValidator.metres(errors, "presentWaterDepth",
        "Estimated Present Water Level Depth", request.presentWaterDepth());
    InspectionCreateValidator.metres(errors, "presentWaterWidth",
        "Estimated Present Water Level Width", request.presentWaterWidth());
    InspectionCreateValidator.metres(errors, "highWaterClearance",
        "Estimated High Water Level Clearance", request.highWaterClearance());
    InspectionCreateValidator.tooLong(errors, "hazardComment", "Comments", request.comment(),
        HAZARD_COMMENT_MAX);
  }

  private static String yesNo(Boolean value) {
    return Boolean.TRUE.equals(value) ? YES : "N";
  }

  /** The inspection, once it is known to exist. */
  private StructureInspectionEntity find(long inspectionId) {
    return inspections.findById(inspectionId)
        .orElseThrow(() -> new InspectionNotFoundException(inspectionId));
  }

  /** The inspection, once it is known to exist and not yet Reviewed or Accepted. */
  private StructureInspectionEntity open(long inspectionId) {
    StructureInspectionEntity inspection = find(inspectionId);
    String status = statusOf(inspection);
    refuseDeleted(inspectionId, status);
    if (status != null && LOCKING_STATUSES.containsKey(status)) {
      throw new InspectionLockedException(inspectionId, LOCKING_STATUSES.get(status), LOCKED);
    }
    return inspection;
  }

  /** Deleted is final: no change of any kind, not even its status (no Change status). */
  private static void refuseDeleted(long inspectionId, String status) {
    if (InspectionStatuses.DELETED.equals(status)) {
      throw new InspectionLockedException(inspectionId, "Deleted", LOCKED);
    }
  }

  /**
   * In Progress or Submitted, or the status it has; into Rejected an inspection reviewer's, from
   * In Progress or Submitted; out of Rejected a P.Eng's only — legacy's "You do not have
   * permission to change this status."
   */
  private void checkStatus(Map<String, String> errors, String current, String status) {
    if (status == null) {
      errors.put(STATUS_FIELD, "Inspection Report Status is required.");
    } else if (!status.equals(current)) {
      if (REJECTED.equals(status)) {
        if (!loggedUser.isInspectionReviewer()) {
          errors.put(STATUS_FIELD, "Only an inspection reviewer can reject an inspection.");
        } else if (!EDITABLE_STATUSES.contains(current)) {
          errors.put(STATUS_FIELD, "Only an In Progress or Submitted inspection can be rejected.");
        }
      } else if (!EDITABLE_STATUSES.contains(status)) {
        errors.put(STATUS_FIELD,
            "Reviewed is set by an inspection reviewer through the review, not saved here.");
      } else if (REJECTED.equals(current) && !loggedUser.isPeng()) {
        errors.put(STATUS_FIELD, "You do not have permission to change this status.");
      }
    }
  }

  /** Not in the future, and no other inspection of the structure on the day. */
  private void checkDate(Map<String, String> errors, StructureInspectionEntity inspection,
      LocalDate date) {
    if (date == null) {
      return;
    }
    if (date.isAfter(LocalDate.now(ZoneId.systemDefault()))) {
      errors.put(DATE_FIELD, "Date of Inspection must not be after today.");
    } else if (inspections.existsOnDateExcept(inspection.getCrossingStructureId(), date,
        inspection.getInspectionId())) {
      errors.put(DATE_FIELD,
          "Inspection with this date already exists. Please choose another Inspection date.");
    }
  }

  private static void required(Map<String, String> errors, String field, String label,
      Object value, boolean required) {
    if (value == null && required) {
      errors.put(field, label + " is required.");
    }
  }

  private static String statusOf(StructureInspectionEntity inspection) {
    InspectionReportStatusEntity status = inspection.getCurrentStatus();
    return status == null ? null : status.getInspectionReportStatusCode();
  }

  private static String upper(String value) {
    return value == null ? null : value.toUpperCase(Locale.ROOT);
  }
}
