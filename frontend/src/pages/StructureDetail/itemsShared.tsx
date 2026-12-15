import { Button, Dropdown, InlineNotification, TableHeader } from '@carbon/react';
import { Link } from 'react-router-dom';

import { auditText, orEmpty, type ItemNotice } from './itemsUtils';

import './itemsTab.scss';

import type { Audited, ItemView } from './UserAudits';
import type { HeaderSort } from '@/utils/headerSort';
import type { ButtonProps } from '@carbon/react';
import type { FC, ReactNode } from 'react';

import { formatShortDate } from '@/utils/date';

/**
 * Pieces shared by the Repairs and Monitoring tabs, which follow one pattern: a toggle and an Add
 * button over a table, a bar with the count and the view over the table, expandable rows, one
 * sorted column at a time, and the outcome of an action at the top of the card.
 */

/** One read-only label and value: label bold 14, value 16, 8px between. */
export const ItemField: FC<{ label: string; value: ReactNode; emptyLabel?: string }> = ({
  label,
  value,
  emptyLabel = 'None',
}) => (
  <div className="items-field">
    <span className="items-field__label">{label}</span>
    <span className="items-field__value">{orEmpty(value, emptyLabel)}</span>
  </div>
);

/** The user audits of the second level: Suggested | Required | Completed. */
export const AuditFields: FC<{ item: Audited }> = ({ item }) => (
  <>
    <ItemField label="Suggested" value={auditText(item.suggested)} emptyLabel="Not suggested" />
    <ItemField label="Required" value={auditText(item.required)} emptyLabel="Not required" />
    <ItemField label="Completed" value={auditText(item.completed)} emptyLabel="Not completed" />
  </>
);

/**
 * The inspection that raised the item, in a new browser tab — no launch icon, as it does not leave
 * the app.
 */
export const InspectionDateLink: FC<{ inspectionId: string | null; date: string | null }> = ({
  inspectionId,
  date,
}) =>
  inspectionId ? (
    <Link
      className="cds--link"
      to={`/inspection/${inspectionId}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      {formatShortDate(date) || 'No date yet'}
    </Link>
  ) : (
    orEmpty(null, 'No inspection')
  );

type ViewOption = { id: ItemView; text: string };

const VIEW_OPTIONS: ViewOption[] = [
  { id: 'OUTSTANDING', text: 'View outstanding' },
  { id: 'ALL', text: 'View all items' },
  { id: 'CURRENT', text: 'View current inspection items' },
];

/**
 * The bar over the table: the count on the left, the view on the right — a Dropdown, which
 * Carbon's own table toolbar does not offer, so the bar is drawn here.
 */
export const ItemsBar: FC<{
  id: string;
  count: string | null;
  view: ItemView;
  /** On an inspection's page only: View current inspection items. */
  withCurrent: boolean;
  onViewChange: (view: ItemView) => void;
}> = ({ id, count, view, withCurrent, onViewChange }) => {
  const items = VIEW_OPTIONS.filter((option) => withCurrent || option.id !== 'CURRENT');
  return (
    <div className="items-bar">
      <p className="items-bar__count" data-testid={`${id}-count`}>
        {count}
      </p>
      <div className="items-bar__view">
        <Dropdown<ViewOption>
          id={`${id}-view`}
          data-testid={`${id}-view`}
          titleText="View"
          hideLabel
          label="View"
          size="sm"
          items={items}
          itemToString={(item) => item?.text ?? ''}
          selectedItem={items.find((item) => item.id === view) ?? items[0]}
          onChange={({ selectedItem }) => {
            if (selectedItem) onViewChange(selectedItem.id);
          }}
        />
      </div>
    </div>
  );
};

export const SortHeader = <Column extends string>({
  column,
  sort,
  onSort,
  className,
  children,
  testId,
}: {
  column: Column;
  sort: HeaderSort<Column>;
  onSort: (column: Column) => void;
  className?: string;
  children: string;
  testId: string;
}) => {
  const sorted = sort.column === column;
  const direction = sorted ? sort.direction : 'NONE';
  const describeClick = () => {
    if (direction === 'ASC') return `Click to sort rows by ${children} header in descending order`;
    if (direction === 'DESC') return `Click to unsort rows by ${children} header`;
    return `Click to sort rows by ${children} header in ascending order`;
  };
  return (
    <TableHeader
      className={className}
      isSortable
      isSortHeader={sorted}
      sortDirection={direction}
      translateWithId={describeClick}
      onClick={() => onSort(column)}
      data-testid={testId}
    >
      {children}
    </TableHeader>
  );
};

export const NoticeBanner: FC<{
  notice: ItemNotice | null;
  onClose: () => void;
  testId: string;
}> = ({ notice, onClose, testId }) =>
  notice ? (
    <InlineNotification
      key={`${notice.kind}-${notice.title}-${notice.subtitle ?? ''}`}
      className="items-notice"
      kind={notice.kind}
      lowContrast
      title={notice.title}
      subtitle={notice.subtitle}
      onClose={() => {
        onClose();
        return false;
      }}
      data-testid={testId}
    />
  ) : null;

/** The row's Edit and Delete, side by side, 4px between each label and its icon. */
export const RowAction: FC<
  Pick<ButtonProps<'button'>, 'kind' | 'renderIcon' | 'onClick'> & {
    label: string;
    hiddenLabel: string;
    testId: string;
  }
> = ({ kind, renderIcon, onClick, label, hiddenLabel, testId }) => (
  <Button
    className="items-table__action"
    kind={kind}
    size="sm"
    renderIcon={renderIcon}
    data-testid={testId}
    onClick={onClick}
  >
    {label} <span className="cds--visually-hidden">{hiddenLabel}</span>
  </Button>
);
