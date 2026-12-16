import { useLayoutEffect, useRef } from 'react';

import type { UserAudit } from './UserAudits';
import type { HeaderSort } from '@/utils/headerSort';
import type { ReactNode, RefObject } from 'react';

import { formatShortDate } from '@/utils/date';

/** Helpers shared by the Repairs and Monitoring tabs; their components are in `itemsShared`. */

/** The table shows pagination only above this many items, as every table in the app. */
export const PAGINATION_THRESHOLD = 10;

/**
 * A value, or — when there is none — a dash on screen with words for a screen reader, as every
 * empty table cell in the app.
 */
export const orEmpty = (value: ReactNode, emptyLabel: string): ReactNode =>
  value === null || value === undefined || value === '' ? (
    <>
      <span aria-hidden="true">—</span>
      <span className="cds--visually-hidden">{emptyLabel}</span>
    </>
  ) : (
    value
  );

/** "IDIR\A, 2023/06/02" — who moved the item to a step, and when. */
export const auditText = (audit: UserAudit | null): string =>
  audit ? [audit.userId, formatShortDate(audit.date)].filter(Boolean).join(', ') : '';

/**
 * One sortable column at a time, as Carbon's sortable tables: a click sorts by the column
 * ascending, a second descending, a third goes back to the default order.
 */
export const nextSingleSort = <Column extends string>(
  current: HeaderSort<Column>,
  column: Column,
  fallback: HeaderSort<Column>,
): HeaderSort<Column> => {
  if (current.column !== column) return { column, direction: 'ASC' };
  if (current.direction === 'ASC') return { column, direction: 'DESC' };
  return fallback;
};

/**
 * `aria-sort` only on the sorted column: Carbon writes "none" on every other sortable header,
 * which a screen reader reads out on each. Taken off after each render; React puts it back only
 * when the header's own value changes, and this takes it off again.
 */
export const useSortedOnlyAriaSort = (): RefObject<HTMLDivElement | null> => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    ref.current
      ?.querySelectorAll('th[aria-sort="none"]')
      .forEach((header) => header.removeAttribute('aria-sort'));
  });
  return ref;
};

/** The outcome of an add, an edit or a delete, at the top of the card until closed. */
export type ItemNotice = { kind: 'success' | 'error'; title: string; subtitle?: string };

/** "1 repair", "3 repairs". */
export const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;
