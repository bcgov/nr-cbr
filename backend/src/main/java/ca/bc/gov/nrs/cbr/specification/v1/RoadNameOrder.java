package ca.bc.gov.nrs.cbr.specification.v1;

import ca.bc.gov.nrs.cbr.struct.v1.HeaderSort;
import jakarta.persistence.Tuple;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Order;
import jakarta.persistence.criteria.Selection;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;

/**
 * The query half of sorting a search by Forest Service Road.
 *
 * <p>The road name is LRMOPS's, and CBR's database has none to order by (2026-11-25). So a search
 * sorted by it first reads every match — only its id and road section — in the order of the other
 * columns chosen, then looks the names up and sorts in Java before paging
 * ({@code RoadNameSortedSearch}).
 *
 * <p>A search's specification calls {@link #select} when it is run as a {@link Tuple} query
 * ({@link #wanted}): then it selects, for each match and in this order, its id, its site's
 * {@code FOREST_FILE_ID} and {@code ROAD_SECTION_ID}, then the sort keys of the columns chosen
 * before Forest Service Road. By position, not alias: a key may be the very path selected as the
 * id (Inspection Search's Id), and one path takes one alias. The rows
 * come ordered by every chosen column but Forest Service Road, then the search's own order; so
 * rows tying on the columns before it are together, already in the order of those after it, and a
 * stable sort by name within each such run gives the order asked for.
 */
public final class RoadNameOrder {

  /** The positions of the selected columns; the keys before the road follow. */
  public static final int ID = 0;
  public static final int FILE = 1;
  public static final int SECTION = 2;
  public static final int BEFORE = 3;

  private RoadNameOrder() {}

  /** Whether the search is being run for its road-name order rather than for rows or a count. */
  static boolean wanted(CriteriaQuery<?> query) {
    return query != null && Tuple.class.equals(query.getResultType());
  }

  /** The Forest Service Road header among those chosen, if it is. */
  public static <C extends Enum<C>> HeaderSort<C> header(List<HeaderSort<C>> sort, C road) {
    return sort.stream().filter(header -> header.column() == road).findFirst().orElse(null);
  }

  /**
   * What each match is selected by: its id, and its site's {@code FOREST_FILE_ID} and
   * {@code ROAD_SECTION_ID}, through the search's joins.
   */
  record Selected(Expression<?> id, Expression<?> forestFileId, Expression<?> roadSectionId) {}

  /**
   * Selects and orders a {@link #wanted} query, as the class describes.
   *
   * @param keys   what a column other than {@code road} sorts on, through the search's joins
   * @param search the search's own order, after the chosen columns; ends unique, so it is total
   */
  @SuppressWarnings("unchecked")
  static <C extends Enum<C>> void select(
      CriteriaQuery<?> query,
      CriteriaBuilder builder,
      Selected match,
      List<HeaderSort<C>> sort,
      C road,
      Function<C, List<Expression<?>>> keys,
      List<Order> search) {
    List<Selection<?>> selected =
        new ArrayList<>(List.of(match.id(), match.forestFileId(), match.roadSectionId()));
    List<Order> order = new ArrayList<>();
    boolean beforeRoad = true;
    for (HeaderSort<C> header : sort) {
      if (header.column() == road) {
        beforeRoad = false;
        continue;
      }
      for (Expression<?> key : keys.apply(header.column())) {
        if (beforeRoad) {
          selected.add(key);
        }
        order.add(header.descending() ? builder.desc(key) : builder.asc(key));
      }
    }
    order.addAll(search);
    ((CriteriaQuery<Tuple>) query).multiselect(selected).orderBy(order);
  }
}
