package ca.bc.gov.nrs.cbr.struct.v1;

import lombok.Builder;

/**
 * The Site – Summary report's criteria: Site Search's, less Site #, Crossing Name, Kilometres and
 * the maintainer's name typed without a pick, plus the reports' Area (business, 2026-12-01). Every
 * criterion is optional; none at all is every site.
 *
 * <p>A multi-select's picks arrive comma-separated in one parameter, as on the other reports.
 *
 * @param siteStatusCode                Status — any of these
 * @param forestFileId                  Project File ID# — a contains match
 * @param roadSectionId                 Br. — a contains match
 * @param structureInspectionStatusCode Inspection Status
 * @param forestServiceRoad             a name picked from LRMOPS's road names, matched exactly
 * @param clientNumber                  Designated Maintainer, as picked
 * @param clientLocationCode            Maintainer Location
 * @param areaOrgUnit                   Area — the sites whose district rolls up into it
 * @param orgUnit                       Forest District — any of these
 * @param managementOrgUnit             Management Area — any of these
 * @param businessAreaOrgUnit           BCTS Business Area — any of these, {@code NONE} for none
 * @param specialAccessCode             Special Access Requirements — any of these
 * @param siteTypeCode                  Site Type
 * @param incomplete                    Incomplete Data? — Site Search's rule
 * @param capitalRoad                   Capital Road
 */
@Builder
public record SiteSummaryCriteria(
    String siteStatusCode,
    String forestFileId,
    String roadSectionId,
    String structureInspectionStatusCode,
    String forestServiceRoad,
    String clientNumber,
    String clientLocationCode,
    String areaOrgUnit,
    String orgUnit,
    String managementOrgUnit,
    String businessAreaOrgUnit,
    String specialAccessCode,
    String siteTypeCode,
    Boolean incomplete,
    Boolean capitalRoad) {

  /** As Site Search's criteria, which decide what each means; Area is applied beside them. */
  public SiteSearchCriteria asSiteSearch() {
    return SiteSearchCriteria.builder()
        .siteStatusCode(siteStatusCode)
        .forestFileId(forestFileId)
        .roadSectionId(roadSectionId)
        .structureInspectionStatusCode(structureInspectionStatusCode)
        .forestServiceRoad(forestServiceRoad)
        .clientNumber(clientNumber)
        .clientLocationCode(clientLocationCode)
        .orgUnit(orgUnit)
        .managementOrgUnit(managementOrgUnit)
        .businessAreaOrgUnit(businessAreaOrgUnit)
        .specialAccessCode(specialAccessCode)
        .siteTypeCode(siteTypeCode)
        .incomplete(incomplete)
        .capitalRoad(capitalRoad)
        .build();
  }
}
