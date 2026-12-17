package ca.bc.gov.nrs.cbr.specification.v1;

import static ca.bc.gov.nrs.cbr.specification.v1.SearchPredicates.contains;
import static ca.bc.gov.nrs.cbr.specification.v1.SearchPredicates.equalsNumber;
import static ca.bc.gov.nrs.cbr.specification.v1.SearchPredicates.equalsNumberOrNone;
import static ca.bc.gov.nrs.cbr.specification.v1.SearchPredicates.equalsText;
import static ca.bc.gov.nrs.cbr.specification.v1.SearchPredicates.inArea;
import static ca.bc.gov.nrs.cbr.specification.v1.SearchPredicates.joinOrFetch;
import static ca.bc.gov.nrs.cbr.specification.v1.SearchPredicates.onRoadSections;
import static ca.bc.gov.nrs.cbr.specification.v1.SearchPredicates.returnsEntities;

import ca.bc.gov.nrs.cbr.model.v1.InspectionReportStatusEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureInspectionEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureInspectionReviewerEntity;
import ca.bc.gov.nrs.cbr.service.v1.InspectionStatuses;
import ca.bc.gov.nrs.cbr.struct.v1.HeaderSort;
import ca.bc.gov.nrs.cbr.struct.v1.RoadSectionKey;
import ca.bc.gov.nrs.cbr.struct.v1.InspectionSearchCriteria;
import ca.bc.gov.nrs.cbr.struct.v1.InspectionSortColumn;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.From;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Order;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.StringUtils;

/**
 * Turns {@link InspectionSearchCriteria} into a JPA {@link Specification} over
 * {@link StructureInspectionEntity}.
 *
 * <p>This replaces {@code CBR.FIND_INSPECTIONS_BY_CRITERIA}, which does not take the criteria as
 * parameters: {@code OracleInspectionDAO.search()} assembles a {@code WHERE} clause as a string,
 * passes a {@code CBR_VARCHAR2_ARRAY} of bind values and their count, and the two must agree by
 * position. The Criteria API cannot express that mistake — each predicate carries its own value.
 *
 * <h2>The shape being reproduced</h2>
 * The legacy query is {@code GET_INSPECTION_BASE_SELECT()} plus the caller's clause:
 *
 * <pre>
 * FROM STRUCTURE_INSPECTION I
 * INNER JOIN INSPECTION_REPORT_STATUS IRS
 *         ON IRS.INSPECTION_ID = I.INSPECTION_ID
 *        AND IRS.INSPECTION_REPORT_STATUS_ID = CBR.GET_LAST_STATUS_ID(I.INSPECTION_ID)
 * INNER JOIN CROSSING_STRUCTURE CR ON I.CROSSING_STRUCTURE_ID = CR.CROSSING_STRUCTURE_ID
 * INNER JOIN CROSSING_SITE      S  ON CR.CROSSING_SITE_ID = S.CROSSING_SITE_ID
 * LEFT  JOIN CBR_ROAD_SEGMENT_VW R   (selected from, never read)
 * LEFT  JOIN CBR_ROAD_SECTION_VW SEC ON S.FOREST_FILE_ID = SEC.FOREST_FILE_ID
 *                                   AND S.ROAD_SECTION_ID = SEC.ROAD_SECTION_ID
 * INNER JOIN INSPECTION_REPORT_STATUS_CODE CD ON IRS...CODE = CD...CODE
 * INNER JOIN CBR_ORG_UNIT O  ON O.ORG_UNIT_NO = S.ORG_UNIT_NO
 * LEFT  JOIN STRUCTURE_INSPECTION_REVIEWER  IR   (displayed; Reviewed By filters it in a subquery)
 * LEFT  JOIN STRCTRE_INSPECTION_TYPE_CODE   SITC (displayed, never filtered here)
 * </pre>
 *
 * <p>The three inner joins that matter are reproduced as inner joins: an inspection with no status
 * history, no structure or no site does not appear, exactly as it does not in legacy. The road
 * section stays a left join, so an inspection whose site has no road section is still found by every
 * other criterion.
 *
 * <p>{@code CBR_ROAD_SEGMENT_VW} is joined by legacy and never read — no column of {@code R} appears
 * in the select list or any predicate. It is dropped here. It is a left join, so it cannot have been
 * filtering anything, and it reaches across a database link (cbr-data-model.local.md §6).
 *
 * <h2>Where this diverges from legacy</h2>
 * Four places, each marked on the member that makes the choice:
 *
 * <ol>
 *   <li><b>The inspection date range is inclusive of both whole months</b>, where legacy's is
 *       neither — see {@link #inspectionDateRange}. This is the one divergence that changes which
 *       rows come back for an ordinary search.</li>
 *   <li><b>The district and business-area filters read {@code CROSSING_SITE} directly</b> rather
 *       than the {@code CBR_ORG_UNIT} alias — see {@link #matching}.</li>
 *   <li><b>The org unit is joined from the {@code ORG_UNIT} table, not the {@code CBR_ORG_UNIT}
 *       view, and joined left</b> — see {@link #fetchAndOrder}.</li>
 *   <li><b>"Structures at previous sites" binds its value</b> instead of concatenating it into the
 *       SQL — see {@link #siteIdPredicate}.</li>
 * </ol>
 */
public final class InspectionSearchSpecifications {

  private InspectionSearchSpecifications() {}


  /*
   * Entity attribute names — strings because the Criteria API takes strings. Named once for the
   * reasons set out on SiteSearchSpecifications.
   */
  private static final String INSPECTION_DATE = "inspectionDate";
  private static final String INSPECTOR_NAME = "inspectorName";
  private static final String SITE_AT_TIME_OF_INSPECTION = "siteAtTimeOfInspection";
  private static final String INSPECTION_REVIEWER_ID = "inspectionReviewerId";
  private static final String REVIEWER_USERID = "userid";
  private static final String INSPECTION_TYPE_CODE = "strctreInspectionTypeCode";
  private static final String CROSSING_STRUCTURE_ID = "crossingStructureId";
  private static final String INSPECTION_ID = "inspectionId";

  /* Associations. */
  private static final String STRUCTURE = "structure";
  private static final String CURRENT_STATUS = "currentStatus";
  private static final String STATUS_CODE = "statusCode";
  private static final String SITE = "site";
  private static final String ORG_UNIT = "orgUnit";

  /* Columns on CROSSING_STRUCTURE. */
  private static final String STRUCTURE_NAME = "crossingStructureName";
  private static final String STRUCTURE_TYPE_CLASS_CODE = "structureTypeClassCode";
  private static final String CLOSE_PROXIMITY_IND = "closeProximityInd";

  /* Columns on CROSSING_SITE. */
  private static final String SITE_ID = "crossingSiteId";
  private static final String FOREST_FILE_ID = "forestFileId";
  private static final String ROAD_SECTION_ID = "roadSectionId";
  private static final String KILOMETRES = "pointOfCommencementDistance";
  private static final String ORG_UNIT_NO = "orgUnitNo";
  private static final String MANAGEMENT_ORG_UNIT_NO = "managementOrgUnitNo";
  private static final String BUSINESS_AREA_ORG_UNIT_NO = "businessAreaOrgUnitNo";

  /* Columns elsewhere. */
  private static final String ORG_UNIT_CODE = "orgUnitCode";
  private static final String STATUS_CODE_VALUE = "inspectionReportStatusCode";
  private static final String STATUS_DESCRIPTION = "description";
  private static final String CROSSING_NAME = "crossingName";
  private static final String STATUS_HISTORY_INSPECTION_ID = "inspectionId";

  /** The value an indicator column carries when it is set. */
  private static final String YES = "Y";

  /** The terminal status. {@link #findChangedReviewed} is defined by its absence and its history. */
  private static final String REVIEWED = "RVD";

  /**
   * Builds the predicate for a set of criteria.
   *
   * <p>Returns a specification that matches everything when nothing is set. The API allows that; the
   * screen does not, because {@code InspectionSearchService} refuses an empty criteria object before
   * it gets here — the same refusal legacy makes with {@code errors.search.select}.
   *
   * <p><b>Divergence 2 — the org-unit filters read {@code CROSSING_SITE}.</b> Legacy maps Forest
   * District to {@code "O." + ORG_UNIT_NO}, the alias of the joined {@code CBR_ORG_UNIT}, while
   * Management Area and BCTS Business Area are mapped to bare column names that resolve to
   * {@code CROSSING_SITE}. Since {@code O} is joined on {@code O.ORG_UNIT_NO = S.ORG_UNIT_NO} the
   * two are the same value, so all three read the site here. That makes the district filter
   * independent of whether the org unit resolves at all, which matters once the join is a left join
   * (divergence 3).
   */
  public static Specification<StructureInspectionEntity> matching(InspectionSearchCriteria criteria) {
    return matching(criteria, List.of());
  }

  /**
   * Builds the predicate, ordered by the header the user chose — or legacy's default when none.
   * Forest Service Road is not applied: see the overload taking road sections.
   *
   * @param sort      the columns the user sorted by, first deciding; none for legacy's order
   */
  public static Specification<StructureInspectionEntity> matching(
      InspectionSearchCriteria criteria, List<HeaderSort<InspectionSortColumn>> sort) {
    return matching(criteria, sort, null);
  }

  /**
   * Builds the predicate, with Forest Service Road matched on road sections: the name picked
   * becomes the sections LRMOPS gives it ({@code RoadNameService#sectionsNamed}), resolved by the
   * caller. {@code criteria.forestServiceRoad()} itself is not read here.
   *
   * @param roadSections the sections LRMOPS gives the name picked; null when none was picked
   */
  public static Specification<StructureInspectionEntity> matching(
      InspectionSearchCriteria criteria, List<HeaderSort<InspectionSortColumn>> sort,
      List<RoadSectionKey> roadSections) {
    return (root, query, builder) -> {
      List<Predicate> predicates = new ArrayList<>();

      // INNER, as legacy: an inspection with no structure, no site or no status history is not a
      // result.
      //
      // Built once, here, and reused by every predicate and by the ordering. When the query returns
      // entities these are *fetch* joins, so the row carries what it needs to be rendered; when it
      // is the count they are plain joins, because a fetch in a count is invalid.
      //
      // <p><b>This is one set of joins, not two.</b> An earlier version created plain joins here
      // and fetches again further down, on the belief that a fetch reuses a join of the same
      // attribute. It does not — {@code root.fetch(X)} is a new join every time — so the emitted
      // SQL joined CROSSING_STRUCTURE, CROSSING_SITE and INSPECTION_REPORT_STATUS twice each, and
      // evaluated the current-status subquery twice per candidate row. See {@link #currentStatus}
      // for why that subquery is the expensive part.
      boolean projecting = returnsEntities(query);
      From<?, ?> structure = joinOrFetch(root, STRUCTURE, JoinType.INNER, projecting);
      From<?, ?> site = joinOrFetch(structure, SITE, JoinType.INNER, projecting);
      From<?, ?> status = joinOrFetch(root, CURRENT_STATUS, JoinType.INNER, projecting);

      // On STRUCTURE_INSPECTION itself.
      contains(builder, root.get(INSPECTOR_NAME), criteria.inspectorName())
          .ifPresent(predicates::add);
      equalsText(builder, root.get(INSPECTION_TYPE_CODE), criteria.inspectionTypeCode())
          .ifPresent(predicates::add);
      if (StringUtils.hasText(criteria.reviewerUserId())) {
        predicates.add(reviewedBy(builder, query, root, criteria.reviewerUserId()));
      }
      inspectionDateRange(builder, root.get(INSPECTION_DATE), criteria)
          .ifPresent(predicates::add);

      // The current status — IRS in legacy, the association here.
      equalsText(builder, status.get(STATUS_CODE_VALUE), criteria.inspectionReportStatusCode())
          .ifPresent(predicates::add);

      // On CROSSING_STRUCTURE.
      contains(builder, structure.get(STRUCTURE_NAME), criteria.structureName())
          .ifPresent(predicates::add);
      equalsText(
          builder, structure.get(STRUCTURE_TYPE_CLASS_CODE), criteria.structureTypeClassCode())
          .ifPresent(predicates::add);

      // Close Proximity is a Y/N indicator and the filter is one-way: switched on it means "close
      // proximity required only", switched off it means "do not filter" — not "the others". Legacy
      // adds the criterion only when the box is ticked, and the toggle's wording follows from that.
      if (Boolean.TRUE.equals(criteria.closeProximity())) {
        predicates.add(builder.equal(structure.get(CLOSE_PROXIMITY_IND), YES));
      }

      // On CROSSING_SITE.
      contains(builder, site.get(FOREST_FILE_ID), criteria.forestFileId())
          .ifPresent(predicates::add);
      contains(builder, site.get(ROAD_SECTION_ID), criteria.roadSectionId())
          .ifPresent(predicates::add);
      equalsNumber(builder, site.get(ORG_UNIT_NO), criteria.orgUnitNo()).ifPresent(predicates::add);
      inArea(builder, query, site.get(ORG_UNIT_NO), criteria.areaOrgUnit())
          .ifPresent(predicates::add);
      equalsNumber(builder, site.get(MANAGEMENT_ORG_UNIT_NO), criteria.managementOrgUnitNo())
          .ifPresent(predicates::add);
      equalsNumberOrNone(builder, site.get(BUSINESS_AREA_ORG_UNIT_NO), criteria.businessAreaOrgUnitNo())
          .ifPresent(predicates::add);

      siteIdPredicate(builder, root, site, criteria).ifPresent(predicates::add);

      // The org unit is read by every results row, so it is joined once here — fetched when
      // projecting — and shared. LEFT: a site pointing at an org unit the table has no row for is
      // still a candidate for every other criterion.
      From<?, ?> orgUnit = joinOrFetch(site, ORG_UNIT, JoinType.LEFT, projecting);
      From<?, ?> statusCode = statusCode(status, query, projecting);

      // The road: the sections LRMOPS gives the name picked (2026-11-25).
      if (roadSections != null) {
        predicates.add(onRoadSections(builder, site, roadSections));
      }

      if (Boolean.TRUE.equals(criteria.mostRecentInspections())) {
        predicates.add(mostRecentInspection(builder, query, root));
      }
      if (Boolean.TRUE.equals(criteria.findChangedReviewed())) {
        predicates.add(findChangedReviewed(builder, query, root, status));
      }

      order(new Joined(root, structure, site, orgUnit, statusCode), query, builder,
          sort);

      return predicates.isEmpty()
          ? builder.conjunction()
          : builder.and(predicates.toArray(new Predicate[0]));
    };
  }

  /**
   * The status's code-table row, for its description: fetched when projecting, as the row shows
   * it; joined for a road-name order, where it may be a key before the road; otherwise not needed.
   */
  private static From<?, ?> statusCode(
      From<?, ?> status, CriteriaQuery<?> query, boolean projecting) {
    if (projecting) {
      return joinOrFetch(status, STATUS_CODE, JoinType.LEFT, true);
    }
    return RoadNameOrder.wanted(query) ? status.join(STATUS_CODE, JoinType.LEFT) : null;
  }

  /**
   * Site #, and what "Include Inspections for Structures at Previous Sites?" does to it.
   *
   * <p>The toggle is not an independent filter: it changes which column Site # is matched against.
   * Off, legacy matches {@code S.CROSSING_SITE_ID}. On, it matches either the site recorded on the
   * inspection or the structure's current site:
   *
   * <pre>
   * (UPPER(I.SITE_AT_TIME_OF_INSPECTION) LIKE UPPER('%value%')
   *   OR UPPER(S.CROSSING_SITE_ID)       LIKE UPPER('%value%'))
   * </pre>
   *
   * <p>So it widens the search to structures that have since moved away from the site being
   * searched. With no Site # entered it does nothing at all, which the legacy form does not say —
   * hence it not counting as a criterion in {@link InspectionSearchCriteria#isEmpty()}.
   *
   * <p><b>Divergence 4 — the value is bound, not concatenated.</b> Legacy builds this branch by
   * string concatenation directly into the dynamic SQL, while every other criterion on the screen
   * goes through the bind array. A site id containing a quote is a broken query at best; the column
   * is 14 characters and the field is user input. The predicate is otherwise identical.
   *
   * <p>The {@code UPPER(...)} on both sides is dropped, because Site Search does not have it either:
   * {@code CROSSING_SITE_ID} is a system-generated key with no lower-case form, so case folding it
   * only prevents Oracle from using its index.
   */
  private static Optional<Predicate> siteIdPredicate(
      CriteriaBuilder builder,
      Root<StructureInspectionEntity> root,
      From<?, ?> site,
      InspectionSearchCriteria criteria) {
    if (!StringUtils.hasText(criteria.siteId())) {
      return Optional.empty();
    }
    Optional<Predicate> onSite = contains(builder, site.get(SITE_ID), criteria.siteId());
    if (!Boolean.TRUE.equals(criteria.findMovedStructures())) {
      return onSite;
    }
    Optional<Predicate> atTimeOfInspection =
        contains(builder, root.get(SITE_AT_TIME_OF_INSPECTION), criteria.siteId());
    return Optional.of(builder.or(atTimeOfInspection.orElseThrow(), onSite.orElseThrow()));
  }

  /**
   * "Most Recent Inspections Only?" — keep only each structure's latest inspection.
   *
   * <pre>
   * I.INSPECTION_DATE = (SELECT MAX(INSPECTION_DATE) FROM STRUCTURE_INSPECTION
   *                       WHERE CROSSING_STRUCTURE_ID = I.CROSSING_STRUCTURE_ID)
   * </pre>
   *
   * <p>Ported as written, including the consequence: <b>two inspections of one structure on the same
   * date both survive this filter</b>, because it compares dates rather than picking one row. That is
   * rarer than it sounds — {@code InspectionSameDateException} refuses a second inspection of a
   * structure on a date that already has one — but the guard is application-level, so historical
   * data can still hold pairs.
   *
   * <p>The subquery is uncorrelated in legacy's text only; {@code I} inside it refers to the outer
   * query, which is what makes it per-structure. {@link Subquery#correlate} is the Criteria API's
   * way of saying the same thing.
   */
  private static Predicate mostRecentInspection(
      CriteriaBuilder builder, CriteriaQuery<?> query, Root<StructureInspectionEntity> root) {
    Subquery<LocalDate> latest = query.subquery(LocalDate.class);
    Root<StructureInspectionEntity> other = latest.from(StructureInspectionEntity.class);
    // The latest of the structure's inspections that are not Deleted: a Deleted one is gone, and
    // must not hide the real most recent one.
    latest.select(builder.greatest(other.<LocalDate>get(INSPECTION_DATE)))
        .where(
            builder.equal(other.get(CROSSING_STRUCTURE_ID), root.get(CROSSING_STRUCTURE_ID)),
            DeletedInspections.notDeleted(builder, latest, other.get(INSPECTION_ID)));
    return builder.and(
        builder.equal(root.get(INSPECTION_DATE), latest),
        DeletedInspections.notDeleted(builder, query, root.get(INSPECTION_ID)));
  }

  /**
   * "Previously Reviewed Inspections Only?" — inspections that reached {@code RVD} and have since
   * moved off it.
   *
   * <pre>
   * IRS.INSPECTION_REPORT_STATUS_CODE != 'RVD'
   *   AND (SELECT COUNT(*) FROM INSPECTION_REPORT_STATUS IRS2
   *         WHERE IRS2.INSPECTION_ID = I.INSPECTION_ID
   *           AND IRS2.INSPECTION_REPORT_STATUS_CODE = 'RVD') > 0
   * </pre>
   *
   * <p>The label understates it. This is not "inspections that have been reviewed" — it is
   * inspections that were reviewed and then <em>changed</em>, which is why the legacy field is called
   * {@code findChangedReviewed}. An inspection currently sitting at {@code RVD} is excluded by the
   * first half.
   *
   * <p>That makes it the only way to find the rows described in cbr-inspection-reviewer.local.md §4:
   * moving an inspection off {@code RVD} nulls its reviewer and P.Eng date, so these history rows are
   * the only surviving evidence that it was ever reviewed.
   *
   * <p>{@code COUNT(*) > 0} is written as an {@code EXISTS}. Identical meaning, and it can stop at
   * the first row.
   */
  private static Predicate findChangedReviewed(
      CriteriaBuilder builder,
      CriteriaQuery<?> query,
      Root<StructureInspectionEntity> root,
      From<?, ?> currentStatus) {
    Subquery<Integer> everReviewed = query.subquery(Integer.class);
    Root<InspectionReportStatusEntity> history = everReviewed.from(InspectionReportStatusEntity.class);
    everReviewed.select(builder.literal(1))
        .where(
            builder.equal(history.get(STATUS_HISTORY_INSPECTION_ID), root.get(INSPECTION_ID)),
            builder.equal(history.get(STATUS_CODE_VALUE), REVIEWED));

    // Reopened ones — not one since Deleted, which the Deleted status finds.
    return builder.and(
        builder.notEqual(currentStatus.get(STATUS_CODE_VALUE), REVIEWED),
        builder.notEqual(currentStatus.get(STATUS_CODE_VALUE), InspectionStatuses.DELETED),
        builder.exists(everReviewed));
  }

  /**
   * Reviewed By: the inspection's reviewer row has this user ID, in any case — legacy's
   * {@code I.INSPECTION_REVIEWER_ID = :id}, keyed on the person rather than the row, because the list
   * comes from FAM and a reviewer may not have a row yet. Then nothing matches.
   */
  private static Predicate reviewedBy(
      CriteriaBuilder builder,
      CriteriaQuery<?> query,
      Root<StructureInspectionEntity> root,
      String userId) {
    Subquery<Long> rows = query.subquery(Long.class);
    Root<StructureInspectionReviewerEntity> reviewer =
        rows.from(StructureInspectionReviewerEntity.class);
    rows.select(reviewer.get(INSPECTION_REVIEWER_ID))
        .where(builder.equal(
            builder.upper(reviewer.get(REVIEWER_USERID)),
            userId.trim().toUpperCase(Locale.ROOT)));
    return root.get(INSPECTION_REVIEWER_ID).in(rows);
  }

  /**
   * The inspection date range.
   *
   * <p><b>Divergence 1, and the only one that changes which rows an ordinary search returns.</b>
   *
   * <p>Legacy parses both bounds as {@code yyyy/MM} and hands them to Oracle as
   * {@code TO_DATE(:n, 'yyyy/MM')}, which resolves a month to <em>its first day</em>. It then emits
   * one of three comparisons:
   *
   * <table>
   *   <caption>Legacy behaviour</caption>
   *   <tr><th>Form filled</th><th>SQL</th><th>What it actually matches</th></tr>
   *   <tr><td>both</td><td>{@code BETWEEN TO_DATE(from) AND TO_DATE(to)}</td>
   *       <td>1st of the start month to the <b>1st</b> of the end month</td></tr>
   *   <tr><td>start only</td><td>{@code > TO_DATE(from)}</td>
   *       <td>strictly after the 1st — the 1st itself is excluded</td></tr>
   *   <tr><td>end only</td><td>{@code < TO_DATE(to)}</td>
   *       <td>strictly before the 1st of the end month</td></tr>
   * </table>
   *
   * <p>So "2026/01 to 2026/12" silently omits 2 – 31 December, and "from 2026/01" omits any
   * inspection dated 1 January. Both halves of that are indefensible on a screen whose label says
   * {@code (yyyy/mm)}: the user named months, and a month is a range of days, not its first one.
   *
   * <p>Here both bounds are inclusive of the whole month — the start month from its 1st, the end
   * month through its last day. That is what the label has always promised.
   *
   * <p>This is the same call Site Search made with its kilometre bounds, for the same reason: legacy
   * mixed {@code BETWEEN} with {@code >} and {@code <}, nothing depended on the asymmetry, and no
   * user could predict it. It is recorded here rather than buried because, unlike that one, it
   * changes result counts on searches people run every day.
   */
  private static Optional<Predicate> inspectionDateRange(
      CriteriaBuilder builder, Expression<LocalDate> path, InspectionSearchCriteria criteria) {
    return SearchPredicates.monthRange(
        builder, path, criteria.inspectionDateStart(), criteria.inspectionDateEnd());
  }

  /** The joins a results row reads, made once in {@code matching} and reused by the ordering. */
  private record Joined(
      Root<StructureInspectionEntity> root,
      From<?, ?> structure,
      From<?, ?> site,
      From<?, ?> orgUnit,
      From<?, ?> statusCode) {}

  /**
   * Orders the results: by the header the user clicked, then by legacy's default.
   *
   * <p>The default is legacy's {@code structureIdDateSort} — structure name ascending, then the
   * newest inspection first — the order {@code InspectionSearchForm.reset()} selected. Its
   * "Sort by" radio is gone from this screen; the results headers replace it. A clicked column
   * goes first, the default then breaks its ties, and the inspection's own id closes the list, so
   * the order is total and a row cannot appear on two pages, or on none, as the user pages
   * through. Text sorts without regard to case.
   *
   * <h3>Why the sort is here and not on the {@code Pageable}</h3>
   * Every key lives on a joined table, and Spring Data resolves a sort path with an <em>inner</em>
   * join — which would drop every inspection whose site has no org unit or road section. Ordering
   * inside the specification is what lets each join type be stated once, and lets the ordering
   * reuse the joins the projection already needs rather than adding more.
   *
   * <h3>Divergence 3 — the org unit</h3>
   * Legacy joins {@code CBR_ORG_UNIT}, a six-branch union whose {@code ORG_UNIT_NO} is not unique
   * across branches, and joins it <em>inner</em>. Two changes here, both following the precedent set
   * by {@link ca.bc.gov.nrs.cbr.model.v1.OrgUnitEntity}: the association reads the {@code ORG_UNIT}
   * table, because a {@code @ManyToOne} onto a non-unique key is a runtime failure; and the join is
   * left, because an inner join would silently drop every inspection whose site points at an org
   * unit the view has no branch for. Legacy drops those rows. Here they appear, with a blank
   * District Code — which is what the legacy screen shows for such a site anyway, when it shows it.
   *
   * <p>Skipped entirely for the count query, which has no ordering.
   */
  private static void order(
      Joined joined,
      CriteriaQuery<?> query,
      CriteriaBuilder builder,
      List<HeaderSort<InspectionSortColumn>> sort) {
    if (RoadNameOrder.wanted(query)) {
      RoadNameOrder.select(query, builder,
          new RoadNameOrder.Selected(joined.root().get(INSPECTION_ID),
              joined.site().get(FOREST_FILE_ID), joined.site().get(ROAD_SECTION_ID)),
          sort, InspectionSortColumn.FOREST_SERVICE_ROAD,
          column -> sortKeys(column, joined, builder),
          legacyOrder(joined, builder));
      return;
    }
    if (!returnsEntities(query)) {
      return;
    }

    List<Order> order = new ArrayList<>();
    for (HeaderSort<InspectionSortColumn> header : sort) {
      for (Expression<?> key : sortKeys(header.column(), joined, builder)) {
        order.add(header.descending() ? builder.desc(key) : builder.asc(key));
      }
    }
    order.addAll(legacyOrder(joined, builder));
    query.orderBy(order);
  }

  /**
   * Legacy's default — structure name, then the newest inspection first — then the inspection's
   * own id, so the order is total.
   */
  private static List<Order> legacyOrder(Joined joined, CriteriaBuilder builder) {
    return List.of(
        builder.asc(joined.structure().get(STRUCTURE_NAME)),
        builder.desc(joined.root().get(INSPECTION_DATE)),
        builder.asc(joined.root().get(INSPECTION_ID)));
  }

  /** What a results column sorts on — the value it displays, through the same joins. */
  private static List<Expression<?>> sortKeys(
      InspectionSortColumn column, Joined joined, CriteriaBuilder builder) {
    return switch (column) {
      case INSPECTION_ID -> List.of(joined.root().get(INSPECTION_ID));
      case DISTRICT -> List.of(joined.orgUnit().get(ORG_UNIT_CODE));
      case INSPECTION_DATE -> List.of(joined.root().get(INSPECTION_DATE));
      case SITE_ID -> List.of(builder.upper(joined.root().get(SITE_AT_TIME_OF_INSPECTION)));
      case STRUCTURE_NAME -> List.of(builder.upper(joined.structure().get(STRUCTURE_NAME)));
      case KILOMETRES -> List.of(joined.site().get(KILOMETRES));
      case CROSSING_NAME -> List.of(builder.upper(joined.site().get(CROSSING_NAME)));
      case PROJECT_FILE -> List.of(
          builder.upper(joined.site().get(FOREST_FILE_ID)),
          builder.upper(joined.site().get(ROAD_SECTION_ID)));
      case STATUS -> List.of(builder.upper(joined.statusCode().get(STATUS_DESCRIPTION)));
      // LRMOPS's, not the database's: sorted in Java (RoadNameOrder).
      case FOREST_SERVICE_ROAD -> List.of();
    };
  }
}
