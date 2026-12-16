import { CompleteWorkTechnician } from '@carbon/pictograms-react';
import { Button, Dropdown, InlineNotification, TableHeader } from '@carbon/react';
import { Link } from 'react-router-dom';

import { FilesPictogram } from './documents/EmptyFiles';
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

/** How the Repairs or Monitoring tab names its items in its empty state. */
export type ItemNouns = {
  /** "repair", "monitoring item". */
  one: string;
  /** "repairs", "monitoring items". */
  many: string;
  /** "repairs", "items" — after "Change the view to see". */
  short: string;
};

/**
 * In place of the table when the view has nothing to show, under the bar, which stays so the view
 * can be changed: a pictogram, a title and a message, per view. No button — Add is in the toolbar
 * above, and so is the toggle for the hidden items.
 *
 * <p>View outstanding and View all items list the structure's items from every inspection; View
 * current inspection items only this inspection's, so an empty one does not mean there are none.
 */
export const ItemsEmpty: FC<{
  view: ItemView;
  nouns: ItemNouns;
  /** Items left out as from before the current superstructure, while the toggle is off. */
  hidden: number;
  testId: string;
}> = ({ view, nouns, hidden, testId }) => {
  const { one, many, short } = nouns;
  const capitalized = many.charAt(0).toUpperCase() + many.slice(1);
  let title: string;
  let message: string;
  if (view === 'OUTSTANDING') {
    title = `No outstanding ${many}`;
    message = 'Change the view to see all items.';
  } else if (view === 'CURRENT') {
    title = `No ${many} for this inspection`;
    message = `Change the view to see ${short} from other inspections.`;
  } else if (hidden > 0) {
    title = `No current ${many}`;
    message = `${hidden} ${hidden === 1 ? one : many} from before the current superstructure ${
      hidden === 1 ? 'is' : 'are'
    } hidden.`;
  } else {
    title = `No ${many}`;
    message = `${capitalized} added to this structure will appear here.`;
  }
  return (
    <div className="items-empty" data-testid={testId}>
      {view === 'OUTSTANDING' ? (
        <CompleteWorkTechnician className="items-empty__pictogram" size={48} aria-hidden="true" />
      ) : (
        <FilesPictogram className="items-empty__pictogram" />
      )}
      <h3 className="items-empty__title">{title}</h3>
      <p className="items-empty__text">{message}</p>
    </div>
  );
};
