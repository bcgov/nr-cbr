package ca.bc.gov.nrs.cbr.struct.v1;

import jakarta.validation.constraints.Pattern;
import lombok.Builder;

/**
 * The Repairs Summary report's criteria (legacy CBR005), as query parameters. Every one optional.
 *
 * <p>Repair Status, Repair Priority and Structural Safety take a code or one of legacy's groups of
 * them: {@code OUT} (Outstanding — Suggested, Required or Carried Forward), {@code SOR} (Suggested
 * or Required), and for priority and safety any codes joined with {@code &}, e.g. {@code U&H&M}.
 */
@Builder
public record RepairsSummaryCriteria(
    String structureName,
    String siteId,
    String siteStatusCode,
    String siteTypeCode,
    String clientNumber,
    String clientLocationCode,
    String repairStatusCode,
    String repairPriorityCode,
    String repairClassCode,
    /** Area, legacy's: an Area's number, matching each site whose district rolls up into it. */
    String areaOrgUnit,
    String orgUnit,
    String businessAreaOrgUnit,
    String managementOrgUnit,
    String forestServiceRoad,
    String forestFileId,
    String roadSectionId,
    /** Kilometres, an inclusive range, as on the Structure Inventory reports (2026-12-01). */
    @Pattern(regexp = SiteSearchCriteria.DECIMAL, message = StructureSearchCriteria.INVALID_KILOMETRES)
    String kiloStart,
    @Pattern(regexp = SiteSearchCriteria.DECIMAL, message = StructureSearchCriteria.INVALID_KILOMETRES)
    String kiloEnd,
    Boolean downrated,
    Boolean mostRecentInspections,
    RepairsSummarySort sortBy) {

  /** Outstanding: suggested, required or carried forward — legacy's default. */
  public static final String OUTSTANDING = "OUT";

  /** Suggested or required. */
  public static final String SUGGESTED_OR_REQUIRED = "SOR";

  /**
   * What separates the codes of a group of priorities or of classes, as a {@code split} pattern:
   * legacy's {@code &} ({@code U&H&M}), or the comma a multi-select sends ({@code U,H,M}).
   */
  public static final String GROUP_SEPARATOR = "[&,]";

  /** The order chosen, or legacy's default: project, branch and kilometre. */
  public RepairsSummarySort sortOrDefault() {
    return sortBy == null ? RepairsSummarySort.PROJECT_BRANCH_KM : sortBy;
  }
}
