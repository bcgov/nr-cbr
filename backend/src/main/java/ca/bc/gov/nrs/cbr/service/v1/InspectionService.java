package ca.bc.gov.nrs.cbr.service.v1;

import static ca.bc.gov.nrs.cbr.service.v1.InspectionStatuses.DELETED;

import ca.bc.gov.nrs.cbr.exception.InspectionDeletedException;
import ca.bc.gov.nrs.cbr.exception.InspectionNotFoundException;
import ca.bc.gov.nrs.cbr.model.v1.InspectionReportStatusEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureInspectionEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureLoadRatingEntity;
import ca.bc.gov.nrs.cbr.repository.v1.CrossingStructureRepository;
import ca.bc.gov.nrs.cbr.repository.v1.InspectionReportStatusRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureInspectionRepository;
import ca.bc.gov.nrs.cbr.security.LoggedUserHelper;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Operations on an inspection itself, as opposed to searching for one or editing its record. */
@Service
public class InspectionService {

  private static final Logger log = LoggerFactory.getLogger(InspectionService.class);

  private final StructureInspectionRepository inspections;
  private final CrossingStructureRepository structures;
  private final InspectionReportStatusRepository statusHistory;
  private final LoadRatingService loadRatingService;
  private final LoggedUserHelper loggedUser;

  public InspectionService(
      StructureInspectionRepository inspections,
      CrossingStructureRepository structures,
      InspectionReportStatusRepository statusHistory,
      LoadRatingService loadRatingService,
      LoggedUserHelper loggedUser) {
    this.inspections = inspections;
    this.structures = structures;
    this.statusHistory = statusHistory;
    this.loadRatingService = loadRatingService;
    this.loggedUser = loggedUser;
  }

  /**
   * Marks an inspection Deleted — the business's delete, for an inspection entered in error.
   *
   * <p><b>Nothing is removed.</b> A Deleted status row joins the inspection's history, with who and
   * when, and the inspection, its findings, files and history all stay. From then on it is treated
   * as gone (see {@link InspectionStatuses#DELETED}): reports leave it out, its repairs and
   * monitoring items leave the structure's lists, and it can no longer be changed. It is not
   * restored — the business chose a status that is final over the hard delete legacy did (and that
   * this method did for an Offline inspection until the Deleted status came in).
   *
   * <p>From any status. A Reviewed or Accepted inspection may have supplied the structure's current
   * load rating, which is read through each inspection's latest status — so once the Deleted row is
   * in, the structure takes whatever rating is now the most recent, or none. Its schedule (next
   * planned inspection) is left as it is, as Change status leaves it.
   *
   * <p>Gated on {@link ca.bc.gov.nrs.cbr.security.CbrAuthorities#APPROVE}: a P.Eng (or an
   * inspection reviewer), no one else.
   *
   * @param inspectionId the {@code STRUCTURE_INSPECTION.INSPECTION_ID}
   * @throws InspectionNotFoundException if no such inspection exists
   * @throws InspectionDeletedException  if it is Deleted already
   */
  @Transactional
  public void delete(Long inspectionId) {
    StructureInspectionEntity inspection = inspections.findById(inspectionId)
        .orElseThrow(() -> new InspectionNotFoundException(inspectionId));
    String current = Optional.ofNullable(inspection.getCurrentStatus())
        .map(InspectionReportStatusEntity::getInspectionReportStatusCode)
        .orElse(null);
    if (DELETED.equals(current)) {
      throw new InspectionDeletedException(inspectionId);
    }

    statusHistory.save(InspectionReportStatusEntity.builder()
        .inspectionId(inspectionId)
        .inspectionReportStatusCode(DELETED)
        .entryUserid(loggedUser.getLoggedUserId())
        .entryTimestamp(LocalDateTime.now(ZoneId.systemDefault()))
        .build());
    // The current rating is read through each inspection's latest status: the new row must be in.
    statusHistory.flush();
    adoptTheRemainingLoadRating(inspection.getCrossingStructureId());
    log.info("Inspection {} marked Deleted (was {})", inspectionId, current);
  }

  /** The structure takes whatever rating is now the most recent, or none. */
  private void adoptTheRemainingLoadRating(Long structureId) {
    if (structureId == null) {
      return;
    }
    BigDecimal rating = loadRatingService.currentLoadRating(structureId)
        .map(StructureLoadRatingEntity::getLoadRating)
        .orElse(null);
    structures.updateCurrentLoadRating(structureId, rating, null);
    log.info("Structure {} now carries load rating {}", structureId,
        rating == null ? "none" : rating.toPlainString());
  }
}
