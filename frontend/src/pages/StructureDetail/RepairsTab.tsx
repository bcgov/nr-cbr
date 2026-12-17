import { Add, Edit, Tools, TrashCan } from '@carbon/icons-react';
import {
  Button,
  InlineNotification,
  Pagination,
  SkeletonText,
  Table,
  TableBody,
  TableCell,
  TableExpandedRow,
  TableExpandHeader,
  TableExpandRow,
  TableHead,
  TableHeader,
  TableRow,
  Toggle,
} from '@carbon/react';
import { Fragment, useRef, useState } from 'react';

import DestructiveModal from '@/components/core/DestructiveModal';
import SortableHeader, { ResetSort } from '@/components/core/SortableHeader';

import Card from './Card';
import { describe, money, number } from './format';
import {
  AuditFields,
  InspectionDateLink,
  ItemField,
  ItemsBar,
  ItemsEmpty,
  NoticeBanner,
  RowAction,
  type ItemNouns,
} from './itemsShared';
import {
  PAGINATION_THRESHOLD,
  orEmpty,
  plural,
  useSortedOnlyAriaSort,
  type ItemNotice,
} from './itemsUtils';
import RepairDialog, { type RepairSaved } from './RepairDialog';

import type { RepairSortColumn, RepairView, StructureRepair } from './repairsResponse';
import type { SortOrder } from '@/utils/headerSort';
import type { FC } from 'react';

import { useAuthorization } from '@/hooks/useAuthorization';
import { useDeleteStructureRepair, useStructureRepairs } from '@/hooks/useStructureSearch';
import { apiErrorMessage } from '@/utils/apiError';
import { formatShortDate } from '@/utils/date';
import { effectiveSort } from '@/utils/headerSort';

type Props = {
  structureId: string;
  /** True once the tab has been opened; nothing is fetched before. */
  opened: boolean;
  /**
   * On an inspection's page: the inspection, which adds the third view, View current inspection
   * items, and the Add repair button.
   */
  inspectionId?: string;
  /**
   * On an inspection's page: the inspection has been Reviewed or Rejected, so nothing here changes
   * any more — no Add, and no Actions column.
   */
  locked?: boolean;
  /** On an inspection's page: the inspection is Reviewed, so the tab opens on its own items. */
  reviewed?: boolean;
};

const DEFAULT_PAGE_SIZE = 10;
const PAGE_SIZES = [10, 20, 50];

type SortColumn = Extract<RepairSortColumn, 'NUMBER' | 'STATUS' | 'TYPE' | 'PRIORITY' | 'QUANTITY'>;

/** Repair number ascending: the order the tab opens on, and the one a third click returns to. */
/** The order the table opens in, shown on its header; Reset sort goes back to it. */
const DEFAULT_SORT: SortOrder<SortColumn> = [{ column: 'NUMBER', direction: 'ASC' }];

/** The sortable columns, in the table's order; Description and Actions do not sort. */
const SORTABLE: { column: SortColumn; label: string; className?: string }[] = [
  {
    column: 'NUMBER',
    label: 'Repair number',
    className: 'items-table__number--repair items-table__nowrap',
  },
  { column: 'STATUS', label: 'Status', className: 'items-table__nowrap' },
  { column: 'TYPE', label: 'Repair type' },
  { column: 'PRIORITY', label: 'Priority', className: 'items-table__nowrap' },
  { column: 'QUANTITY', label: 'Quantity', className: 'items-table__nowrap' },
];

/** How the empty state names these items. */
const NOUNS: ItemNouns = { one: 'repair', many: 'repairs', short: 'repairs' };

/** Statuses that are not outstanding, with what the success message adds in View outstanding. */
const LEAVES_OUTSTANDING: Record<string, string> = {
  COM: 'Completed repairs show under View all items.',
  NRQ: 'Not required repairs show under View all items.',
};

/**
 * The Repairs tab, on the structure page and on an inspection's: the structure's repairs, a page at
 * a time from the server, in a two-level table. Add repair (inspection page only, CBR-858), Edit
 * (Level 1 and up) and Delete (Level 2 and up) open a side panel or a confirmation; the outcome
 * shows at the top of the card.
 */
const RepairsTab: FC<Props> = ({
  structureId,
  opened,
  inspectionId,
  locked = false,
  reviewed = false,
}) => {
  const authorization = useAuthorization();
  // On an inspection's page, an inspector adds and edits repairs while inspecting; on the
  // structure page, Level 1. Delete is Level 2's on either.
  const canEdit =
    !locked &&
    (inspectionId === undefined ? authorization.canEdit : authorization.canWriteInspection);
  const canDelete = !locked && authorization.canDelete;
  // A repair is always raised by an inspection (CBR-858): added from an inspection's page only.
  const canAdd = canEdit && inspectionId !== undefined;
  const hasActions = canEdit || canDelete;

  const deleteRepair = useDeleteStructureRepair(structureId, inspectionId);
  const [pendingDelete, setPendingDelete] = useState<StructureRepair | null>(null);
  /** The repair being edited, `'new'` while one is being added, or null. */
  const [editing, setEditing] = useState<StructureRepair | 'new' | null>(null);
  const launcher = useRef<HTMLElement | null>(null);
  const [notice, setNotice] = useState<ItemNotice | null>(null);
  // Once its inspection is reviewed, what it raised is what is looked at.
  const [view, setView] = useState<RepairView>(reviewed ? 'CURRENT' : 'OUTSTANDING');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  /** The user's sort, several columns at once; empty for the default. */
  const [sort, setSort] = useState<SortOrder<SortColumn>>([]);
  const [includeBeforeInstall, setIncludeBeforeInstall] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const tableRef = useSortedOnlyAriaSort();

  // Carbon's Pagination is one-based; the backend is zero-based.
  const loaded = useStructureRepairs(
    structureId,
    opened,
    view,
    page - 1,
    pageSize,
    includeBeforeInstall,
    { inspectionId, sort: effectiveSort(sort, DEFAULT_SORT) },
  );
  const rows = loaded.data?.page.content ?? [];
  const total = loaded.data?.page.totalElements ?? 0;
  const beforeInstall = loaded.data?.beforeInstallCount ?? 0;
  const columnCount = 1 + SORTABLE.length + 1 + (hasActions ? 1 : 0);

  const openPanel = (target: StructureRepair | 'new', element: HTMLElement) => {
    launcher.current = element;
    setEditing(target);
  };

  const saved = ({ number: savedNumber, statusCode, added }: RepairSaved) => {
    const leaves = view === 'OUTSTANDING' ? LEAVES_OUTSTANDING[statusCode] : undefined;
    setNotice({
      kind: 'success',
      // INS-10g: "Repair added."; INS-10h: "Repair 42 updated."
      title: added ? 'Repair added.' : `Repair ${savedNumber} updated.`,
      subtitle: leaves,
    });
  };

  const toggleExpanded = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const table = (
    <>
      {/* Back to the default order, once the user's sort differs from it. */}
      <ResetSort
        sort={sort}
        onSortChange={(next) => {
          setSort(next);
          setPage(1);
        }}
        data-testid="structure-repairs-reset-sort"
      />
      <div className="items-table__scroll" ref={tableRef}>
        <Table size="sm" aria-label="Repairs">
          <TableHead>
            <TableRow>
              <TableExpandHeader aria-label="Expand" />
              {SORTABLE.map(({ column, label, className }) => (
                <SortableHeader
                  key={column}
                  column={column}
                  sort={sort}
                  defaultSort={DEFAULT_SORT}
                  className={className}
                  onSortChange={(next) => {
                    setSort(next);
                    setPage(1);
                  }}
                  data-testid={`structure-repairs-sort-${column}`}
                >
                  {label}
                </SortableHeader>
              ))}
              <TableHeader>Description</TableHeader>
              {hasActions && <TableHeader>Actions</TableHeader>}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((repair, index) => {
              const open = expanded.has(repair.id);
              const zebra = index % 2 === 0 ? 'items-table__row--odd' : 'items-table__row--even';
              const name = `repair ${number(repair.number)}`;
              return (
                <Fragment key={repair.id}>
                  <TableExpandRow
                    className={zebra}
                    isExpanded={open}
                    onExpand={() => toggleExpanded(repair.id)}
                    aria-label={`${open ? 'Collapse' : 'Expand'} ${name}`}
                    expandIconDescription={`${open ? 'Collapse' : 'Expand'} ${name}`}
                    data-testid={`structure-repair-${repair.id}`}
                  >
                    <TableCell className="items-table__nowrap">
                      {orEmpty(number(repair.number), 'No number')}
                    </TableCell>
                    <TableCell className="items-table__nowrap">
                      {orEmpty(describe(repair.status), 'No status')}
                    </TableCell>
                    <TableCell>{orEmpty(describe(repair.type), 'No repair type')}</TableCell>
                    <TableCell className="items-table__nowrap">
                      {orEmpty(describe(repair.priority), 'No priority')}
                    </TableCell>
                    <TableCell className="items-table__nowrap">
                      {orEmpty(number(repair.quantity), 'No quantity')}
                    </TableCell>
                    <TableCell className="items-table__description">
                      {orEmpty(repair.description, 'No description')}
                    </TableCell>
                    {hasActions && (
                      <TableCell className="items-table__nowrap">
                        <div className="items-table__actions">
                          {canEdit && (
                            <RowAction
                              kind="ghost"
                              renderIcon={Edit}
                              label="Edit"
                              hiddenLabel={name}
                              testId={`structure-repair-edit-${repair.id}`}
                              onClick={(event) => openPanel(repair, event.currentTarget)}
                            />
                          )}
                          {canDelete && (
                            <RowAction
                              kind="danger--ghost"
                              renderIcon={TrashCan}
                              label="Delete"
                              hiddenLabel={name}
                              testId={`structure-repair-delete-${repair.id}`}
                              onClick={(event) => {
                                launcher.current = event.currentTarget;
                                setPendingDelete(repair);
                              }}
                            />
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableExpandRow>
                  {open && (
                    <TableExpandedRow
                      className={zebra}
                      colSpan={columnCount}
                      data-testid={`structure-repair-details-${repair.id}`}
                    >
                      <div className="items-table__details">
                        <ItemField
                          label="Inspection date"
                          value={
                            <InspectionDateLink
                              inspectionId={repair.inspectionId}
                              date={repair.inspectionDate}
                            />
                          }
                        />
                        <ItemField
                          label="Completed date"
                          value={formatShortDate(repair.completedDate)}
                          emptyLabel="No completed date"
                        />
                        <ItemField
                          label="Estimate ($)"
                          value={money(repair.estimate)}
                          emptyLabel="No estimate"
                        />
                        <ItemField
                          label="Actual ($)"
                          value={money(repair.actualCost)}
                          emptyLabel="No actual cost"
                        />
                        <AuditFields item={repair} />
                      </div>
                    </TableExpandedRow>
                  )}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </>
  );

  return (
    <div className="structure-detail__tab-panel" data-testid="structure-repairs-tab">
      <Card title="Repairs" icon={Tools} testId="structure-section-repairs">
        <NoticeBanner
          notice={notice}
          onClose={() => setNotice(null)}
          testId="structure-repairs-notice"
        />

        {(beforeInstall > 0 || includeBeforeInstall || canAdd) && (
          <div className="items-toolbar">
            {(beforeInstall > 0 || includeBeforeInstall) && (
              <Toggle
                id="structure-show-early-repairs"
                size="sm"
                hideLabel
                labelText={`Show repairs from before the current superstructure (${beforeInstall})`}
                toggled={includeBeforeInstall}
                onToggle={(checked) => {
                  setIncludeBeforeInstall(checked);
                  setPage(1);
                }}
              />
            )}
            {canAdd && (
              <Button
                className="items-toolbar__add"
                kind="tertiary"
                size="sm"
                renderIcon={Add}
                data-testid="structure-repair-add"
                onClick={(event) => openPanel('new', event.currentTarget)}
              >
                Add repair
              </Button>
            )}
          </div>
        )}

        {loaded.isError && (
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title="Repairs could not be loaded"
            subtitle={apiErrorMessage(loaded.error, 'Try again in a moment.')}
            data-testid="structure-repairs-error"
          />
        )}
        {!loaded.data && !loaded.isError && (
          <div data-testid="structure-repairs-loading">
            <SkeletonText paragraph lineCount={4} />
          </div>
        )}
        {loaded.data && (
          <div className="items-table">
            <ItemsBar
              id="structure-repairs"
              count={plural(total, 'repair', 'repairs')}
              view={view}
              withCurrent={inspectionId !== undefined}
              onViewChange={(next) => {
                setView(next);
                setPage(1);
              }}
            />
            {rows.length === 0 ? (
              <ItemsEmpty
                view={view}
                nouns={NOUNS}
                hidden={includeBeforeInstall ? 0 : beforeInstall}
                testId="structure-repairs-empty"
              />
            ) : (
              table
            )}
            {total > PAGINATION_THRESHOLD && (
              <Pagination
                size="sm"
                page={page}
                pageSize={pageSize}
                pageSizes={PAGE_SIZES}
                totalItems={total}
                onChange={({ page: nextPage, pageSize: nextPageSize }) => {
                  setPage(nextPage);
                  setPageSize(nextPageSize);
                }}
              />
            )}
          </div>
        )}
      </Card>

      {editing !== null && (
        <RepairDialog
          key={editing === 'new' ? 'new' : editing.id}
          structureId={structureId}
          inspectionId={inspectionId}
          repair={editing === 'new' ? null : editing}
          launcherRef={launcher}
          onSaved={saved}
          onClose={() => setEditing(null)}
        />
      )}

      <DestructiveModal
        open={pendingDelete !== null}
        title={`Delete repair ${number(pendingDelete?.number)}?`}
        message="This action cannot be undone."
        confirmButtonText="Delete"
        loading={deleteRepair.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          const repair = pendingDelete;
          if (repair === null) return;
          deleteRepair.mutate(repair.id, {
            onSuccess: () => {
              setPendingDelete(null);
              setNotice({ kind: 'success', title: `Repair ${number(repair.number)} deleted.` });
            },
            onError: (error) => {
              setPendingDelete(null);
              setNotice({
                kind: 'error',
                title: `Repair ${number(repair.number)} was not deleted.`,
                subtitle: apiErrorMessage(
                  error,
                  'Try again, or contact support if this continues.',
                ),
              });
            },
          });
        }}
      />
    </div>
  );
};

export default RepairsTab;
