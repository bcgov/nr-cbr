package ca.bc.gov.nrs.cbr.specification.v1;

import ca.bc.gov.nrs.cbr.model.v1.CrossingSiteEntity;
import ca.bc.gov.nrs.cbr.struct.v1.RoadSectionKey;
import ca.bc.gov.nrs.cbr.struct.v1.SiteSummaryCriteria;
import java.util.List;
import org.springframework.data.jpa.domain.Specification;

/**
 * The Site – Summary report's sites: Site Search's criteria and order
 * ({@link SiteSearchSpecifications}), within the Area chosen.
 */
public final class SiteSummaryReportSpecifications {

  private static final String ORG_UNIT_NO = "orgUnitNo";

  private SiteSummaryReportSpecifications() {}

  /**
   * The sites matching, in Site Search's order — district code, road section, kilometre, Site #.
   *
   * @param roadSections the sections LRMOPS gives the Forest Service Road picked; null for none
   */
  public static Specification<CrossingSiteEntity> matching(
      SiteSummaryCriteria criteria, List<RoadSectionKey> roadSections) {
    Specification<CrossingSiteEntity> area = (root, query, builder) ->
        SearchPredicates.inArea(builder, query, root.get(ORG_UNIT_NO), criteria.areaOrgUnit())
            .orElse(builder.conjunction());
    return SiteSearchSpecifications.matching(criteria.asSiteSearch(), List.of(), roadSections)
        .and(area);
  }
}
