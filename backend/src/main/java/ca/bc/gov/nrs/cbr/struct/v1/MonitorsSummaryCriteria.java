package ca.bc.gov.nrs.cbr.struct.v1;

import jakarta.validation.constraints.Pattern;
import lombok.Builder;

/**
 * The Monitors Summary report's criteria (legacy CBR011), as query parameters. Every one optional.
 *
 * <p>Beyond legacy's (business, 2026-12-01): Site #, contained in the site's; Management Area; and
 * Kilometres, an inclusive range, as on the Structure Inventory reports.
 */
@Builder
public record MonitorsSummaryCriteria(
    String structureName,
    /** Site #. A contains match. */
    String siteId,
    String siteStatusCode,
    String siteTypeCode,
    String clientNumber,
    String clientLocationCode,
    String monitoringStatusCode,
    /** Area, legacy's: an Area's number, matching each site whose district rolls up into it. */
    String areaOrgUnit,
    String orgUnit,
    String managementOrgUnit,
    String businessAreaOrgUnit,
    String forestServiceRoad,
    String forestFileId,
    String roadSectionId,
    @Pattern(regexp = SiteSearchCriteria.DECIMAL, message = StructureSearchCriteria.INVALID_KILOMETRES)
    String kiloStart,
    @Pattern(regexp = SiteSearchCriteria.DECIMAL, message = StructureSearchCriteria.INVALID_KILOMETRES)
    String kiloEnd,
    Boolean mostRecentInspections,
    MonitorsSummarySort sortBy) {

  /** The order chosen, or legacy's default: project, branch and kilometre. */
  public MonitorsSummarySort sortOrDefault() {
    return sortBy == null ? MonitorsSummarySort.PROJECT_BRANCH_KM : sortBy;
  }
}
