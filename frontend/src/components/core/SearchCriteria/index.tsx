import { Search as SearchIcon } from '@carbon/icons-react';
import { Button, Checkbox } from '@carbon/react';
import { useLayoutEffect, useRef } from 'react';

import type { FC, ReactNode } from 'react';

import './searchCriteria.scss';

/**
 * The search pages' filter grid: four equal columns across the full width with a 32px gutter,
 * stepping down to two and then one as the window narrows. Fields flow into it in the order given, so each form
 * lists its fields row by row as the design lays them out.
 */
export const SearchGrid: FC<{ children: ReactNode }> = ({ children }) => {
  const grid = useLevelRows();
  return (
    <div ref={grid} className="search-criteria">
      {children}
    </div>
  );
};

/**
 * A cell's labels: a pair's two (and its dash's invisible one), or the cell's own — a checkbox in
 * a field row brings its invisible one, so it stays on the input line.
 */
const labelsOf = (cell: Element): HTMLElement[] =>
  (cell.classList.contains('search-criteria__half')
    ? [...cell.children].map((child) =>
        child.classList.contains('search-criteria__dash')
          ? child.querySelector<HTMLElement>('.search-criteria__label-space')
          : child.querySelector<HTMLElement>('.cds--label'),
      )
    : [cell.querySelector<HTMLElement>('.cds--label')]
  ).filter((label): label is HTMLElement => label !== null);

/**
 * Keeps every row's inputs on one line when a label wraps — "Inspection date from" in a narrow
 * column: each label in the row takes the height of the row's tallest. Measured again when the
 * grid's width changes or its cells do (Show more filters).
 */
const useLevelRows = () => {
  const grid = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = grid.current;
    if (!element) return undefined;
    const level = () => {
      const cells = [...element.children].map((cell) => ({ cell, labels: labelsOf(cell) }));
      for (const { labels } of cells) {
        for (const label of labels) label.style.minBlockSize = '';
      }
      // Cells on one row share a top.
      const rows = new Map<number, HTMLElement[]>();
      for (const { cell, labels } of cells) {
        const top = Math.round(cell.getBoundingClientRect().top);
        rows.set(top, [...(rows.get(top) ?? []), ...labels]);
      }
      for (const labels of rows.values()) {
        const tallest = Math.max(0, ...labels.map((label) => label.getBoundingClientRect().height));
        for (const label of labels) label.style.minBlockSize = `${tallest}px`;
      }
    };
    level();
    if (typeof ResizeObserver === 'undefined') return undefined;
    // Deferred a frame: the heights set here resize the grid, which must not re-enter this
    // observer's own callback.
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(level);
    };
    let width = element.getBoundingClientRect().width;
    const resized = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width === width) return;
      width = entry.contentRect.width;
      later();
    });
    const changed = new MutationObserver(later);
    resized.observe(element);
    changed.observe(element, { childList: true });
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      changed.disconnect();
    };
  }, []);
  return grid;
};

/**
 * Two fields sharing one column, half each with 16px between them. With `range`, a "–" sits
 * centred in that gap at the height of the inputs, hidden from screen readers: each input has its
 * own full label. `smallLabels` matches the dash to the year ranges' 12px labels. A label that
 * wraps keeps the row level: see `useLevelRows`.
 */
export const HalfPair: FC<{ children: ReactNode; range?: boolean; smallLabels?: boolean }> = ({
  children,
  range = false,
  smallLabels = false,
}) => (
  <div className="search-criteria__half">
    {children}
    {range && (
      <span className="search-criteria__dash" aria-hidden="true">
        {/* An invisible label, so the dash lines up with the inputs whatever the label's size. */}
        <span
          className={`cds--label search-criteria__label-space${
            smallLabels ? ' search-criteria__label--small' : ''
          }`}
        >
          &nbsp;
        </span>
        <span className="search-criteria__dash-mark">–</span>
      </span>
    )}
  </div>
);

/** A cell the design leaves empty on the four-column grid; it collapses on narrower layouts. */
export const EmptyCell: FC = () => <div className="search-criteria__empty" aria-hidden="true" />;

/** A field spanning two columns — Designated maintainer. */
export const SpanTwo: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="search-criteria__span-2">{children}</div>
);

/** A cell spanning the whole row: Show more filters. */
export const FullRow: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="search-criteria__full">{children}</div>
);

type CheckboxProps = {
  id: string;
  labelText: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** In a row of fields: the box sits on the inputs' line, not their labels'. */
  inputLine?: boolean;
  /**
   * Why the box cannot be ticked yet — "Enter a site # first". It then looks disabled but stays
   * focusable (`aria-disabled`, read-only), with the reason as its helper.
   */
  unavailable?: string;
};

/** A yes/no filter. Checkboxes rather than toggles: they apply on Search, not at once. */
export const FilterCheckbox: FC<CheckboxProps> = ({
  id,
  labelText,
  checked,
  onChange,
  inputLine = false,
  unavailable,
}) => {
  // The reason is rendered here rather than as Carbon's helperText, which Carbon shows but does not
  // tie to the box: aria-describedby is what makes a screen reader say it.
  const reasonId = `${id}-reason`;
  const box = (
    <div>
      <Checkbox
        id={id}
        data-testid={id}
        className={unavailable ? 'search-criteria__unavailable' : undefined}
        labelText={labelText}
        checked={checked}
        readOnly={Boolean(unavailable)}
        aria-disabled={unavailable ? true : undefined}
        aria-describedby={unavailable ? reasonId : undefined}
        onChange={(_event, { checked: next }) => onChange(next)}
      />
      {unavailable && (
        <div id={reasonId} className="cds--form__helper-text">
          {unavailable}
        </div>
      )}
    </div>
  );
  if (!inputLine) return box;
  return (
    <div className="search-criteria__check">
      {/* An invisible label above, the height of the fields' own, so the box meets their inputs. */}
      <span className="cds--label search-criteria__label-space" aria-hidden="true">
        &nbsp;
      </span>
      <div className="search-criteria__input-line">{box}</div>
    </div>
  );
};

/** Clear all and Search: the last row, right-aligned. */
export const SearchActions: FC<{ idPrefix: string; onClear: () => void }> = ({
  idPrefix,
  onClear,
}) => (
  <div className="search-criteria__actions">
    <Button
      kind="tertiary"
      size="sm"
      type="button"
      onClick={onClear}
      data-testid={`${idPrefix}-reset`}
    >
      Clear all
    </Button>
    <Button
      kind="primary"
      size="sm"
      type="submit"
      renderIcon={SearchIcon}
      data-testid={`${idPrefix}-submit`}
    >
      Search
    </Button>
  </div>
);
