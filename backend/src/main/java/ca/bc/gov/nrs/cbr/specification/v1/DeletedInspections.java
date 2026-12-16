package ca.bc.gov.nrs.cbr.specification.v1;

import static ca.bc.gov.nrs.cbr.service.v1.InspectionStatuses.DELETED;

import ca.bc.gov.nrs.cbr.model.v1.InspectionReportStatusEntity;
import jakarta.persistence.criteria.AbstractQuery;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;

/**
 * Leaving Deleted inspections out of a report — what every report does: a Deleted inspection is
 * treated as gone ({@link ca.bc.gov.nrs.cbr.service.v1.InspectionStatuses#DELETED}).
 *
 * <p>Deleted is final — nothing follows it in the history — so "Deleted" is "a Deleted row in its
 * status history", one {@code NOT EXISTS} that also holds for a row with no inspection at all.
 */
public final class DeletedInspections {

  private DeletedInspections() {}

  /**
   * True unless the inspection with this id is Deleted; true for a null id (a repair or item with
   * no inspection).
   *
   * @param query the query or subquery the predicate is used in
   */
  public static Predicate notDeleted(
      CriteriaBuilder builder, AbstractQuery<?> query, Expression<Long> inspectionId) {
    Subquery<Integer> deleted = query.subquery(Integer.class);
    Root<InspectionReportStatusEntity> status = deleted.from(InspectionReportStatusEntity.class);
    deleted.select(builder.literal(1)).where(
        builder.equal(status.get("inspectionId"), inspectionId),
        builder.equal(status.get("inspectionReportStatusCode"), DELETED));
    return builder.not(builder.exists(deleted));
  }
}
