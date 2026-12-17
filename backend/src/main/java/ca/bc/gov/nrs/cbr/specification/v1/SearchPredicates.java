package ca.bc.gov.nrs.cbr.specification.v1;

import ca.bc.gov.nrs.cbr.model.v1.CbrOrgUnitEntity;
import ca.bc.gov.nrs.cbr.struct.v1.RoadSectionKey;
import ca.bc.gov.nrs.cbr.util.CriteriaValues;
import jakarta.persistence.criteria.AbstractQuery;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.From;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Locale;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.util.StringUtils;

/**
 * The predicate shapes every search screen builds its {@code WHERE} clause from.
 *
 * <p>Each answers {@link Optional#empty()} for a criterion the user left blank, so a specification
 * adds only what was asked. Their meanings are legacy's {@code Search} operators, as Site Search
 * documents them: text is an unanchored, case-insensitive contains ({@code Search.LIKE}); codes and
 * numbers are exact; ranges are inclusive at both ends, in all three forms.
 *
 * <p>Shared by Site, Inspection and Structure Search, each of which once carried its own copy —
 * along with {@link #joinOrFetch}, which is not a predicate but is how each of them joins.
 */
final class SearchPredicates {

  private static final String WILDCARD = "%";

  private SearchPredicates() {}

  /**
   * The site is on one of these road sections — the Forest Service Road filter, once the name
   * picked has been turned into sections by LRMOPS ({@code RoadNameService#sectionsNamed}).
   *
   * <p>One {@code FOREST_FILE_ID = ? AND UPPER(ROAD_SECTION_ID) IN (…)} per road, OR'd: grouped
   * by road because a name usually covers a few sections of one road, and the file id compared as
   * stored so an index on it can be used. Section lists are cut at Oracle's 1,000 per {@code IN}.
   *
   * <p>No sections matches nothing: a name LRMOPS gives no section has no sites.
   *
   * @param site the {@code CROSSING_SITE} the search reads
   */
  static Predicate onRoadSections(
      CriteriaBuilder builder, From<?, ?> site, Collection<RoadSectionKey> sections) {
    if (sections.isEmpty()) {
      return builder.disjunction();
    }
    Map<String, List<String>> byRoad = sections.stream().collect(Collectors.groupingBy(
        RoadSectionKey::forestFileId, LinkedHashMap::new,
        Collectors.mapping(RoadSectionKey::roadSectionId, Collectors.toList())));
    List<Predicate> any = new ArrayList<>();
    Expression<String> section = builder.upper(site.get("roadSectionId"));
    byRoad.forEach((road, ids) -> {
      for (int from = 0; from < ids.size(); from += MAX_IN_LIST) {
        any.add(builder.and(
            builder.equal(site.get("forestFileId"), road),
            section.in(ids.subList(from, Math.min(from + MAX_IN_LIST, ids.size())))));
      }
    });
    return builder.or(any.toArray(new Predicate[0]));
  }

  /** Oracle's limit on the values in one {@code IN} list. */
  private static final int MAX_IN_LIST = 1000;

  /**
   * Legacy's {@code Search.LIKE}: text containing the value, ignoring case.
   *
   * <p>The case folding is legacy's: {@code AbstractOracleDMLDAO.generateWhere} emits
   * {@code UPPER(col) LIKE UPPER('%'||?||'%')} for every criterion not declared case-sensitive, and
   * no search form declares one. Without it, typing {@code Deadman Creek} finds nothing, because
   * {@code CROSSING_NAME} holds {@code DEADMAN CREEK}.
   *
   * <p>No index is given up by wrapping the column: the leading wildcard already rules out a range
   * scan. The value is folded in Java with {@link Locale#ROOT} — a default-locale fold turns a
   * Turkish {@code i} into {@code İ} and stops matching.
   */
  static Optional<Predicate> contains(
      CriteriaBuilder builder, Expression<String> path, String value) {
    if (!StringUtils.hasText(value)) {
      return Optional.empty();
    }
    return Optional.of(builder.like(
        builder.upper(path), WILDCARD + value.trim().toUpperCase(Locale.ROOT) + WILDCARD));
  }

  /**
   * A code, exactly — or any of several, comma-separated, as a multi-select sends them
   * ({@link CriteriaValues}).
   */
  static Optional<Predicate> equalsText(
      CriteriaBuilder builder, Expression<String> path, String value) {
    return anyOf(builder, path, CriteriaValues.of(value));
  }

  /**
   * An org unit number, exactly — or any of several, comma-separated. A value that is not a number
   * is left out rather than a 500, and if none is a number the criterion is unset: the form only
   * ever sends numbers picked from a list.
   */
  static Optional<Predicate> equalsNumber(
      CriteriaBuilder builder, Expression<Long> path, String value) {
    List<Long> numbers = new ArrayList<>();
    for (String one : CriteriaValues.of(value)) {
      try {
        numbers.add(Long.valueOf(one));
      } catch (NumberFormatException ex) {
        // Not a number: not one of the form's values, so not a filter.
      }
    }
    return anyOf(builder, path, numbers);
  }

  /**
   * A site's district within an Area — legacy's {@code SEARCH_OLD_FOREST_REGION}, which matched
   * {@code CBR_ORG_UNIT.ROLLUP_AREA_NO} joined on the site's {@code ORG_UNIT_NO}. A subquery here
   * rather than a join, so the filter adds no rows: the district's number is in the Area's.
   *
   * <p>One Area (the reports') or several, comma-separated (the searches' multi-select): a district
   * in any of them matches. Nothing when none is given, or none is a number.
   *
   * @param orgUnitNo the site's Forest District column
   * @param area      the Areas' org-unit numbers
   */
  static Optional<Predicate> inArea(
      CriteriaBuilder builder, AbstractQuery<?> query, Expression<Long> orgUnitNo, String area) {
    List<Long> areaNos = new ArrayList<>();
    for (String one : CriteriaValues.of(area)) {
      try {
        areaNos.add(Long.valueOf(one));
      } catch (NumberFormatException ex) {
        // Not a number: not one of the form's values, so not a filter.
      }
    }
    if (areaNos.isEmpty()) {
      return Optional.empty();
    }
    Subquery<Long> districts = query.subquery(Long.class);
    Root<CbrOrgUnitEntity> unit = districts.from(CbrOrgUnitEntity.class);
    districts.select(unit.get("orgUnitNo")).where(unit.get("rollupAreaNo").in(areaNos));
    return Optional.of(orgUnitNo.in(districts));
  }

  /**
   * As {@link #equalsNumber}, where {@link CriteriaValues#NONE} among the values also matches a row
   * with no number — BCTS Business Area's "Is null". {@code NONE} alone finds only those rows.
   */
  static Optional<Predicate> equalsNumberOrNone(
      CriteriaBuilder builder, Expression<Long> path, String value) {
    boolean none = CriteriaValues.of(value).contains(CriteriaValues.NONE);
    Optional<Predicate> numbers = equalsNumber(builder, path, value);
    if (!none) {
      return numbers;
    }
    return Optional.of(numbers
        .map(match -> builder.or(builder.isNull(path), match))
        .orElseGet(() -> builder.isNull(path)));
  }

  /** {@code = value} for one, {@code IN (…)} for several, nothing for none. */
  static <T> Optional<Predicate> anyOf(
      CriteriaBuilder builder, Expression<T> path, List<T> values) {
    if (values.isEmpty()) {
      return Optional.empty();
    }
    return Optional.of(values.size() == 1 ? builder.equal(path, values.get(0)) : path.in(values));
  }

  /**
   * A decimal range, inclusive; either end may be open.
   *
   * <p><b>Inclusive in all three forms</b>, which legacy is not: with both bounds it emits
   * {@code BETWEEN}, but with one it emits a strict {@code >} or {@code <}, so "from 5 to 10" finds
   * a site at km 5 and "from 5" does not. Each bound also stands on its own — legacy guards the User
   * Km upper bound with a test on {@code kiloEnd}, the wrong getter, so "User Kilometres To" alone
   * is silently dropped.
   */
  static Optional<Predicate> decimalRange(
      CriteriaBuilder builder, Expression<BigDecimal> path, String from, String to) {
    return range(builder, path, decimal(from), decimal(to));
  }

  /** A whole-number range — a span of years — inclusive; either end may be open. */
  static Optional<Predicate> integerRange(
      CriteriaBuilder builder, Expression<Integer> path, String from, String to) {
    return range(builder, path, integer(from), integer(to));
  }

  /** A range over a {@code NUMBER} column mapped as {@code Long} — a culvert's opening width. */
  static Optional<Predicate> longRange(
      CriteriaBuilder builder, Expression<Long> path, String from, String to) {
    Integer lower = integer(from);
    Integer upper = integer(to);
    return range(builder, path,
        lower == null ? null : lower.longValue(), upper == null ? null : upper.longValue());
  }

  /**
   * Whether this execution returns entities rather than a count, or a road-name order's tuples
   * ({@link RoadNameOrder}). Spring Data runs the first two from one specification, and a fetch or
   * an ordering is invalid in the count; the tuples select and order for themselves.
   */
  static boolean returnsEntities(CriteriaQuery<?> query) {
    return query != null
        && !Long.class.equals(query.getResultType())
        && !long.class.equals(query.getResultType())
        && !RoadNameOrder.wanted(query);
  }

  /**
   * One join, fetched when the query returns entities.
   *
   * <p>Every association a search joins is read by its results row, so when the query projects
   * entities each join is a fetch and the page is one statement. Left lazy they would be the
   * classic N+1 — a page of twenty rows costing twenty extra selects per association, invisible in
   * a test with three rows and very visible on a district. In a count, which cannot fetch, it is a
   * plain join, there for the predicates.
   *
   * <p>Only for to-one associations: those duplicate no row, need no {@code distinct}, and do not
   * interfere with paging the way a collection fetch would.
   *
   * <p>The cast is safe and is the standard way to use a fetch as a join: Hibernate's
   * {@code Fetch} implementations are {@code Join}s. It is what lets one join serve the predicate,
   * the ordering and the projection instead of three.
   *
   * @param type {@link JoinType#LEFT} for an association a row may lack — a site with no road, a
   *             structure with no site — so the row is kept rather than dropped
   */
  static <X, Y> From<X, Y> joinOrFetch(
      From<?, X> parent, String attribute, JoinType type, boolean projecting) {
    return projecting
        ? (From<X, Y>) parent.<X, Y>fetch(attribute, type)
        : parent.<X, Y>join(attribute, type);
  }

  private static <T extends Comparable<? super T>> Optional<Predicate> range(
      CriteriaBuilder builder, Expression<T> path, T lower, T upper) {
    if (lower != null && upper != null) {
      return Optional.of(builder.between(path, lower, upper));
    }
    if (lower != null) {
      return Optional.of(builder.greaterThanOrEqualTo(path, lower));
    }
    if (upper != null) {
      return Optional.of(builder.lessThanOrEqualTo(path, upper));
    }
    return Optional.empty();
  }

  // A malformed bound reads as no bound: @Pattern on the criteria refuses it with a 400 first.
  private static BigDecimal decimal(String value) {
    if (!StringUtils.hasText(value)) {
      return null;
    }
    try {
      return new BigDecimal(value.trim());
    } catch (NumberFormatException ex) {
      return null;
    }
  }

  private static Integer integer(String value) {
    if (!StringUtils.hasText(value)) {
      return null;
    }
    try {
      return Integer.valueOf(value.trim());
    } catch (NumberFormatException ex) {
      return null;
    }
  }

  /**
   * {@code yyyy/M} accepts both {@code 2026/01} and {@code 2026/1}, as legacy's
   * {@code SimpleDateFormat("yyyy/MM")} does, and as the {@code @Pattern}s on the criteria allow.
   */
  private static final DateTimeFormatter MONTH = DateTimeFormatter.ofPattern("yyyy/M");

  /**
   * A date within a range of whole months, {@code yyyy/mm}: the start month from its 1st, the end
   * month through its last day, either end optional. A value that is not a month is treated as
   * unset — {@code @Pattern} on the criteria rejects it with a 400 before it reaches here.
   */
  static Optional<Predicate> monthRange(
      CriteriaBuilder builder, Expression<LocalDate> path, String start, String end) {
    YearMonth from = month(start);
    YearMonth to = month(end);
    if (from != null && to != null) {
      return Optional.of(builder.between(path, from.atDay(1), to.atEndOfMonth()));
    }
    if (from != null) {
      return Optional.of(builder.greaterThanOrEqualTo(path, from.atDay(1)));
    }
    if (to != null) {
      return Optional.of(builder.lessThanOrEqualTo(path, to.atEndOfMonth()));
    }
    return Optional.empty();
  }

  /**
   * {@code uuuu/M/d}, strictly: {@code 2026/02/30} is not a day. Accepts {@code 2026/1/5} as legacy's
   * {@code SimpleDateFormat("yyyy/MM/dd")} does, and as the {@code @Pattern}s on the criteria allow.
   */
  private static final DateTimeFormatter DAY =
      DateTimeFormatter.ofPattern("uuuu/M/d").withResolverStyle(ResolverStyle.STRICT);

  /**
   * A date within a range of days, {@code yyyy/mm/dd}, both ends included, either end optional. A
   * value that is not a day is treated as unset — the criteria's {@code @Pattern} rejects a
   * malformed one with a 400 first, and the form a day that does not exist.
   */
  static Optional<Predicate> dayRange(
      CriteriaBuilder builder, Expression<LocalDate> path, String start, String end) {
    return range(builder, path, day(start), day(end));
  }

  private static LocalDate day(String value) {
    if (!StringUtils.hasText(value)) {
      return null;
    }
    try {
      return LocalDate.parse(value.trim(), DAY);
    } catch (DateTimeParseException ex) {
      return null;
    }
  }

  private static YearMonth month(String value) {
    if (!StringUtils.hasText(value)) {
      return null;
    }
    try {
      return YearMonth.parse(value.trim(), MONTH);
    } catch (DateTimeParseException ex) {
      return null;
    }
  }
}
