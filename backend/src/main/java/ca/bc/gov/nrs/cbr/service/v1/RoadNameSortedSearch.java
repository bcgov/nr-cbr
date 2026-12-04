package ca.bc.gov.nrs.cbr.service.v1;

import ca.bc.gov.nrs.cbr.specification.v1.RoadNameOrder;
import ca.bc.gov.nrs.cbr.struct.v1.RoadSectionKey;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Tuple;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Root;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Component;

/**
 * One page of a search sorted by Forest Service Road — LRMOPS's name, which the database does not
 * have (2026-11-25). Shared by Structure, Site and Inspection Search.
 *
 * <p>Reads every match's id and road section in the order of the other columns chosen
 * ({@link RoadNameOrder}); looks the names of their distinct sections up in one
 * {@link RoadNameService#namesOf}; sorts by name, without regard to case, within each run of rows
 * the columns chosen before it tie on, blank names last either way; then loads the page's rows
 * through the search's own specification, so they are fetched as an unsorted page's are.
 *
 * <p>Costs a lookup of every road section the search matches, so a wide search sorted this way is
 * slower than by any other column. The size and time are logged.
 */
@Component
public class RoadNameSortedSearch {

  private static final Logger log = LoggerFactory.getLogger(RoadNameSortedSearch.class);

  private final EntityManager entityManager;
  private final RoadNameService roadNames;

  public RoadNameSortedSearch(EntityManager entityManager, RoadNameService roadNames) {
    this.entityManager = entityManager;
    this.roadNames = roadNames;
  }

  /**
   * One page, by road name.
   *
   * @param type        the entity searched
   * @param matching    the search's specification, with its sort; it selects for the road-name
   *                    order when run as a tuple query, and fetches rows when run for entities
   * @param idAttribute the entity's id attribute
   * @param idOf        the id of a loaded row
   * @param descending  whether Forest Service Road was chosen descending
   */
  public <E, I> Page<E> page(
      Class<E> type,
      Specification<E> matching,
      String idAttribute,
      Function<E, I> idOf,
      boolean descending,
      Pageable pageable,
      JpaSpecificationExecutor<E> repository) {
    long start = System.nanoTime();
    CriteriaBuilder builder = entityManager.getCriteriaBuilder();
    CriteriaQuery<Tuple> query = builder.createTupleQuery();
    Root<E> root = query.from(type);
    query.where(matching.toPredicate(root, query, builder));
    List<Tuple> rows = entityManager.createQuery(query).getResultList();

    Map<RoadSectionKey, String> names = roadNames.namesOf(
        rows.stream().map(RoadNameSortedSearch::section).filter(Objects::nonNull).toList());
    List<Object> ordered = order(rows, names, descending);

    int from = (int) Math.min(pageable.getOffset(), ordered.size());
    List<Object> ids = ordered.subList(from, Math.min(from + pageable.getPageSize(), ordered.size()));
    Map<Object, E> loaded = ids.isEmpty()
        ? Map.of()
        : repository.findAll(matching.and((one, unused, cb) -> one.get(idAttribute).in(ids)))
            .stream()
            .collect(Collectors.toMap(idOf, Function.identity()));
    log.info("{} search sorted {} row(s) by road name, {} ms",
        type.getSimpleName(), ordered.size(), (System.nanoTime() - start) / 1_000_000);
    return new PageImpl<>(
        ids.stream().map(loaded::get).filter(Objects::nonNull).toList(), pageable, ordered.size());
  }

  /** The ids, by road name within each run of rows that tie on the columns chosen before it. */
  static List<Object> order(List<Tuple> rows, Map<RoadSectionKey, String> names,
      boolean descending) {
    Comparator<String> byName = descending
        ? String.CASE_INSENSITIVE_ORDER.reversed()
        : String.CASE_INSENSITIVE_ORDER;
    List<Ordered> ordered = new ArrayList<>(rows.size());
    List<Object> previous = null;
    int run = -1;
    for (Tuple row : rows) {
      Object[] all = row.toArray();
      List<Object> before = Arrays.asList(all).subList(RoadNameOrder.BEFORE, all.length);
      if (!before.equals(previous)) {
        run++;
        previous = before;
      }
      RoadSectionKey section = section(row);
      ordered.add(new Ordered(row.get(RoadNameOrder.ID), run,
          section == null ? null : names.get(section)));
    }
    // Stable: within a run and a name, the query's order — the columns after the road, then the
    // search's own.
    ordered.sort(Comparator.comparingInt(Ordered::run)
        .thenComparing(Ordered::roadName, Comparator.nullsLast(byName)));
    return ordered.stream().map(Ordered::id).toList();
  }

  private static RoadSectionKey section(Tuple row) {
    return RoadSectionKey.of(
        row.get(RoadNameOrder.FILE, String.class), row.get(RoadNameOrder.SECTION, String.class));
  }

  /** A match's place in the road-name order. */
  private record Ordered(Object id, int run, String roadName) {}
}
