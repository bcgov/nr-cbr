import { Add, Edit, TrashCan, View } from '@carbon/icons-react';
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
import { describe, number } from './format';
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
import MonitorDialog, { type MonitorSaved } from './MonitorDialog';

import type { MonitorSortColumn, MonitorView, StructureMonitor } from './monitorsResponse';
import type { SortOrder } from '@/utils/headerSort';
import type { FC } from 'react';

import { useAuthorization } from '@/hooks/useAuthorization';
import { useDeleteStructureMonitor, useStructureMonitors } from '@/hooks/useStructureSearch';
import { apiErrorMessage } from '@/utils/apiError';
import { effectiveSort } from '@/utils/headerSort';

type Props = {
  structureId: string;
  /** True once the tab has been opened; nothing is fetched before. */
  opened: boolean;
  /**
   * On an inspection's page: the inspection, which adds the third view, View current inspection
   * items.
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

type SortColumn = Extract<MonitorSortColumn, 'NUMBER' | 'STATUS' | 'FREQUENCY'>;

/** Monitor number ascending: the order the tab opens on, and the one a third click returns to. */
/** The order the table opens in, shown on its header; Reset sort goes back to it. */
const DEFAULT_SORT: SortOrder<SortColumn> = [{ column: 'NUMBER', direction: 'ASC' }];

/** The sortable columns, in the table's order; Description and Actions do not sort. */
const SORTABLE: { column: SortColumn; label: string; className?: string }[] = [
  {
    column: 'NUMBER',
    label: 'Monitor number',
    className: 'items-table__number--monitor items-table__nowrap',
  },
  { column: 'STATUS', label: 'Status', className: 'items-table__nowrap' },
  { column: 'FREQUENCY', label: 'Frequency' },
];

/** How the empty state names these items. */
const NOUNS: ItemNouns = {
  one: 'monitoring item',
  many: 'monitoring items',
  short: 'items',
};

/** Statuses that are not outstanding, with what the success message adds in View outstanding. */
const LEAVES_OUTSTANDING: Record<string, string> = {
  COM: 'Completed items show under View all items.',
  NRQ: 'Not required items show under View all items.',
};

/**
 * The Monitoring tab, on the structure page and on an inspection's: the structure's monitoring
 * items, a page at a time from the server, in a two-level table. Add and Edit (Level 1 and up) open
 * a side panel, Delete (Level 2 and up) a confirmation; the outcome shows at the top of the card.
 *
 * <p>Each tab has its own view, so choosing View all items here does not change Repairs.
 */
const MonitoringTab: FC<Props> = ({
  structureId,
  opened,
  inspectionId,
  locked = false,
  reviewed = false,
}) => {
  const authorization = useAuthorization();
  // On an inspection's page, an inspector adds and edits items while inspecting; on the structure
  // page, Level 1. Delete is Level 2's on either.
  const canEdit =
    !locked &&
    (inspectionId === undefined ? authorization.canEdit : authorization.canWriteInspection);
  const canDelete = !locked && authorization.canDelete;
  const hasActions = canEdit || canDelete;

  /** The item being edited, `'new'` while one is being added, or null. */
  const [editing, setEditing] = useState<StructureMonitor | 'new' | null>(null);
  const launcher = useRef<HTMLElement | null>(null);
  const [notice, setNotice] = useState<ItemNotice | null>(null);
  const deleteMonitor = useDeleteStructureMonitor(structureId, inspectionId);
  const [pendingDelete, setPendingDelete] = useState<StructureMonitor | null>(null);
  // Once its inspection is reviewed, what it raised is what is looked at.
  const [view, setView] = useState<MonitorView>(reviewed ? 'CURRENT' : 'OUTSTANDING');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  /** The user's sort, several columns at once; empty for the default. */
  const [sort, setSort] = useState<SortOrder<SortColumn>>([]);
  const [includeBeforeInstall, setIncludeBeforeInstall] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const tableRef = useSortedOnlyAriaSort();

  // Carbon's Pagination is one-based; the backend is zero-based.
  const loaded = useStructureMonitors(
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

  const openPanel = (target: StructureMonitor | 'new', element: HTMLElement) => {
    launcher.current = element;
    setEditing(target);
  };

  const saved = ({ number: savedNumber, statusCode, added }: MonitorSaved) => {
    const leaves = view === 'OUTSTANDING' ? LEAVES_OUTSTANDING[statusCode] : undefined;
    setNotice({
      kind: 'success',
      // INS-12: "Monitoring item 3 added." / "… updated." — with its number, unlike Repairs' "Repair added."
      title: `Monitoring item ${savedNumber} ${added ? 'added' : 'updated'}.`,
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
        data-testid="structure-monitors-reset-sort"
      />
      <div className="items-table__scroll" ref={tableRef}>
        <Table size="sm" aria-label="Monitoring">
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
                  data-testid={`structure-monitors-sort-${column}`}
                >
                  {label}
                </SortableHeader>
              ))}
              <TableHeader>Description</TableHeader>
              {hasActions && <TableHeader>Actions</TableHeader>}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((monitor, index) => {
              const open = expanded.has(monitor.id);
              const zebra = index % 2 === 0 ? 'items-table__row--odd' : 'items-table__row--even';
              const name = `monitoring item ${number(monitor.number)}`;
              const frequency = [describe(monitor.frequency), monitor.frequencyComment]
                .filter(Boolean)
                .join(' — ');
              return (
                <Fragment key={monitor.id}>
                  <TableExpandRow
                    className={zebra}
                    isExpanded={open}
                    onExpand={() => toggleExpanded(monitor.id)}
                    aria-label={`${open ? 'Collapse' : 'Expand'} ${name}`}
                    expandIconDescription={`${open ? 'Collapse' : 'Expand'} ${name}`}
                    data-testid={`structure-monitor-${monitor.id}`}
                  >
                    <TableCell className="items-table__nowrap">
                      {orEmpty(number(monitor.number), 'No number')}
                    </TableCell>
                    <TableCell className="items-table__nowrap">
                      {orEmpty(describe(monitor.status), 'No status')}
                    </TableCell>
                    <TableCell>{orEmpty(frequency, 'No frequency')}</TableCell>
                    <TableCell className="items-table__description">
                      {orEmpty(monitor.description, 'No description')}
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
                              testId={`structure-monitor-edit-${monitor.id}`}
                              onClick={(event) => openPanel(monitor, event.currentTarget)}
                            />
                          )}
                          {canDelete && (
                            <RowAction
                              kind="danger--ghost"
                              renderIcon={TrashCan}
                              label="Delete"
                              hiddenLabel={name}
                              testId={`structure-monitor-delete-${monitor.id}`}
                              onClick={(event) => {
                                launcher.current = event.currentTarget;
                                setPendingDelete(monitor);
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
                      data-testid={`structure-monitor-details-${monitor.id}`}
                    >
                      <div className="items-table__details">
                        <ItemField
                          label="Inspection date"
                          value={
                            <InspectionDateLink
                              inspectionId={monitor.inspectionId}
                              date={monitor.inspectionDate}
                            />
                          }
                        />
                        <AuditFields item={monitor} />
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
    <div className="structure-detail__tab-panel" data-testid="structure-monitoring-tab">
      <Card title="Monitoring" icon={View} testId="structure-section-monitoring">
        <NoticeBanner
          notice={notice}
          onClose={() => setNotice(null)}
          testId="structure-monitors-notice"
        />

        {(beforeInstall > 0 || includeBeforeInstall || canEdit) && (
          <div className="items-toolbar">
            {(beforeInstall > 0 || includeBeforeInstall) && (
              <Toggle
                id="structure-show-early-monitors"
                size="sm"
                hideLabel
                labelText={`Show monitoring items from before the current superstructure (${beforeInstall})`}
                toggled={includeBeforeInstall}
                onToggle={(checked) => {
                  setIncludeBeforeInstall(checked);
                  setPage(1);
                }}
              />
            )}
            {canEdit && (
              <Button
                className="items-toolbar__add"
                kind="tertiary"
                size="sm"
                renderIcon={Add}
                data-testid="structure-monitor-add"
                onClick={(event) => openPanel('new', event.currentTarget)}
              >
                Add monitoring item
              </Button>
            )}
          </div>
        )}

        {loaded.isError && (
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title="Monitoring items could not be loaded"
            subtitle={apiErrorMessage(loaded.error, 'Try again in a moment.')}
            data-testid="structure-monitors-error"
          />
        )}
        {!loaded.data && !loaded.isError && (
          <div data-testid="structure-monitors-loading">
            <SkeletonText paragraph lineCount={4} />
          </div>
        )}
        {loaded.data && (
          <div className="items-table">
            <ItemsBar
              id="structure-monitors"
              count={plural(total, 'monitoring item', 'monitoring items')}
              view={view}
              withCurrent={inspectionId !== undefined}
              onViewChange={(next) => {
                setView(next);
                setPage(1);
              }}
            />
            {/* Empty: the text alone, no headers and no pagination; the bar stays. */}
            {rows.length === 0 ? (
              <ItemsEmpty
                view={view}
                nouns={NOUNS}
                hidden={includeBeforeInstall ? 0 : beforeInstall}
                testId="structure-monitors-empty"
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
        <MonitorDialog
          key={editing === 'new' ? 'new' : editing.id}
          structureId={structureId}
          inspectionId={inspectionId}
          monitor={editing === 'new' ? null : editing}
          launcherRef={launcher}
          onSaved={saved}
          onClose={() => setEditing(null)}
        />
      )}

      <DestructiveModal
        open={pendingDelete !== null}
        title={`Delete monitoring item ${number(pendingDelete?.number)}?`}
        message="This action cannot be undone."
        confirmButtonText="Delete"
        loading={deleteMonitor.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          const monitor = pendingDelete;
          if (monitor === null) return;
          deleteMonitor.mutate(monitor.id, {
            onSuccess: () => {
              setPendingDelete(null);
              setNotice({
                kind: 'success',
                title: `Monitoring item ${number(monitor.number)} deleted.`,
              });
            },
            onError: (error) => {
              setPendingDelete(null);
              setNotice({
                kind: 'error',
                title: `Monitoring item ${number(monitor.number)} was not deleted.`,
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

export default MonitoringTab;
