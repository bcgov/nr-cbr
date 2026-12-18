import { Close } from '@carbon/icons-react';
import { Button, TableHeader } from '@carbon/react';

import type { SortOrder } from '@/utils/headerSort';

import {
  directionOf,
  effectiveSort,
  nextSort,
  nextSortFromDefault,
  positionOf,
} from '@/utils/headerSort';

import './index.scss';

type Props<Column extends string> = {
  'column': Column;
  /** The columns the table is sorted by, first deciding; empty for its default order. */
  'sort': SortOrder<Column>;
  /** Absent where the table is shown without sorting: a plain header then. */
  'onSortChange'?: (next: SortOrder<Column>) => void;
  /** The header's text — plain, as it also names the column in the sort button's description. */
  'children': string;
  /**
   * The table's visible default order (the search pages'): its column shows its arrow while the
   * user has no sort, the first click replaces it, and a number shows each column's place once two
   * or more are sorted. Absent, `sort` empty is an unmarked default and every click adds.
   */
  'defaultSort'?: SortOrder<Column>;
  'className'?: string;
  'data-testid'?: string;
};

/**
 * A table header that sorts — every sortable table's, so they all sort the same way.
 *
 * <p>A click adds this column to the columns already sorted, to break their ties, or turns or takes
 * it out when it is sorted already (see `nextSort`). Sorted by more than one, only the arrows show
 * on screen; a screen reader also hears each sorted header's place in the order.
 */
/**
 * What the next click on a header does, for a screen reader. Carbon's own wording, but from the
 * text: Carbon writes the header's children into it, which turns anything beside the text into
 * "false" or "[object Object]". And a click on an unsorted header adds it once something else is
 * sorted.
 */
const describeClick = <Column extends string>(
  sort: SortOrder<Column>,
  label: string,
  direction: 'ASC' | 'DESC' | 'NONE',
): string => {
  if (direction === 'ASC') return `Click to sort rows by ${label} header in descending order`;
  if (direction === 'DESC') return `Click to unsort rows by ${label} header`;
  if (sort.length > 0) return `Click to add the ${label} header to the sort, in ascending order`;
  return `Click to sort rows by ${label} header in ascending order`;
};

const SortableHeader = <Column extends string>({
  column,
  sort,
  onSortChange,
  children,
  className,
  defaultSort,
  'data-testid': testId,
}: Props<Column>) => {
  const shown = defaultSort ? effectiveSort(sort, defaultSort) : sort;
  const position = positionOf(shown, column);
  const direction = directionOf(shown, column);
  return (
    <TableHeader
      className={className}
      isSortable={Boolean(onSortChange)}
      isSortHeader={position > 0}
      sortDirection={direction}
      translateWithId={() => describeClick(sort, children, direction)}
      onClick={() =>
        onSortChange?.(
          defaultSort ? nextSortFromDefault(sort, column, defaultSort) : nextSort(sort, column),
        )
      }
      data-testid={testId}
    >
      {children}
      {/* With a visible default, the place in the order shows beside the arrow once two or more
          columns are sorted; a screen reader hears it from the text after it, as before. */}
      {defaultSort && shown.length > 1 && position > 0 && (
        <span className="sortable-header__priority" aria-hidden="true">
          {position}
        </span>
      )}
      {shown.length > 1 && position > 0 && (
        <span className="cds--visually-hidden">
          , sort {position} of {shown.length}
        </span>
      )}
    </TableHeader>
  );
};

/**
 * Back to a table's visible default order — "Reset sort" — shown only while the
 * user's sort differs from it.
 */
export const ResetSort = <Column extends string>({
  sort,
  onSortChange,
  'data-testid': testId,
}: {
  'sort': SortOrder<Column>;
  'onSortChange'?: (next: SortOrder<Column>) => void;
  'data-testid'?: string;
}) =>
  onSortChange && sort.length > 0 ? (
    <div className="clear-sort">
      <Button
        kind="ghost"
        size="sm"
        renderIcon={Close}
        onClick={() => onSortChange([])}
        data-testid={testId}
      >
        Reset sort
      </Button>
    </div>
  ) : null;

export default SortableHeader;
