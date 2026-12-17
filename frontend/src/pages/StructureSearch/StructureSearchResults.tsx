import { Archive, TrashCan, Undo } from '@carbon/icons-react';
import {
  Button,
  DataTableSkeleton,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
} from '@carbon/react';
import { Link } from 'react-router-dom';

import { SearchEmptyState, SearchResultsFrame } from '@/components/core/SearchResults';
import SortableHeader, { ResetSort } from '@/components/core/SortableHeader';

import { DEFAULT_SORT } from './types';

import type { StructureSearchResult, StructureSort, StructureSortColumn } from './types';
import type { StructureLinkState } from '@/pages/StructureDetail';
import type { FC } from 'react';

import { NO_RESULTS, orDash } from '@/components/core/SearchResults/messages';
import { roadNameCase } from '@/utils/roadName';

type Props = {
  results: StructureSearchResult[];
  totalItems: number;
  /** True while a search is in flight. */
  loading?: boolean;
  page: number;
  pageSize: number;
  onPageChange: (next: { page: number; pageSize: number }) => void;
  /** The user's sort; empty for the default order. */
  sort?: StructureSort;
  onSortChange?: (next: StructureSort) => void;
  /**
   * Archive, Unarchive and Delete, on each row — the legacy `/deleteStructure` gate, Level 2 and
   * above. Without it the Actions column is left off.
   */
  canAct?: boolean;
  onArchive?: (row: StructureSearchResult) => void;
  onUnarchive?: (row: StructureSearchResult) => void;
  onDelete?: (row: StructureSearchResult) => void;
};

/**
 * Every column sorts, on the server — the results are paged there. Forest Service Road too: the
 * name is LRMOPS's, so the server looks up every match's name and sorts them before paging, which
 * makes it slower than the others on a wide search.
 */
const COLUMNS: { column: StructureSortColumn; label: string }[] = [
  { column: 'STRUCTURE_NAME', label: 'Structure #' },
  { column: 'SITE_ID', label: 'Site #' },
  { column: 'DISTRICT', label: 'District code' },
  { column: 'FOREST_SERVICE_ROAD', label: 'Forest Service Road' },
  { column: 'KILOMETRES', label: 'KM' },
  { column: 'CROSSING_NAME', label: 'Crossing Name' },
  { column: 'TYPE_CLASS', label: 'Type/Class' },
  { column: 'PROJECT_FILE', label: 'Project File ID#-Br.' },
  { column: 'MAINTAINER', label: 'Maintainer' },
];

/** "00001012-01 CANFOR CORPORATION"; blank parts drop out rather than leaving a stray dash. */
const maintainer = (row: StructureSearchResult): string =>
  [[row.clientNumber, row.clientLocationCode].filter(Boolean).join('-'), row.clientName]
    .filter(Boolean)
    .join(' ');

/**
 * Structure Search results.
 *
 * <p>Legacy's columns in legacy's order, with its second row — Client # and Client Name — folded
 * into one Maintainer column. Structure # opens the structure and Site # the site. Every header
 * sorts, on the server.
 *
 * <p>For Level 2 and above, an Actions column: Archive on an active row, Unarchive on an archived
 * one (tagged Archived, and listed only when archived structures are asked for), and Delete. One
 * row at a time — no checkboxes and no batch actions.
 */
const StructureSearchResults: FC<Props> = ({
  results,
  totalItems,
  loading = false,
  page,
  pageSize,
  onPageChange,
  sort = [],
  onSortChange,
  canAct = false,
  onArchive,
  onUnarchive,
  onDelete,
}) => {
  const columnCount = COLUMNS.length + (canAct ? 1 : 0);

  if (loading) {
    return (
      <DataTableSkeleton
        role="progressbar"
        aria-label="Searching"
        data-testid="structure-search-loading"
        columnCount={columnCount}
        rowCount={5}
        showHeader={false}
        showToolbar={false}
      />
    );
  }

  if (results.length === 0) {
    return (
      <SearchResultsFrame>
        <SearchEmptyState {...NO_RESULTS} testId="structure-search-empty" />
      </SearchResultsFrame>
    );
  }

  return (
    <SearchResultsFrame>
      <TableContainer
        title={`Structures — ${totalItems} match${totalItems === 1 ? '' : 'es'}`}
        className="bordered-table structure-search__results"
        data-testid="structure-search-results"
      >
        <ResetSort
          sort={sort}
          onSortChange={onSortChange}
          data-testid="structure-search-reset-sort"
        />
        <Table useZebraStyles size="lg">
          <TableHead>
            <TableRow>
              {COLUMNS.map(({ column, label }) => (
                <SortableHeader
                  key={column}
                  column={column}
                  sort={sort}
                  onSortChange={onSortChange}
                  defaultSort={DEFAULT_SORT}
                  // 160px: the header with its arrow (and a priority number) wraps below that.
                  className={
                    column === 'STRUCTURE_NAME' ? 'structure-search__structure-col' : undefined
                  }
                  data-testid={`structure-search-sort-${column}`}
                >
                  {label}
                </SortableHeader>
              ))}
              {canAct && <TableHeader>Actions</TableHeader>}
            </TableRow>
          </TableHead>
          <TableBody>
            {results.map((row) => {
              const name = row.structureName || row.id;
              return (
                <TableRow key={row.id} data-testid={`structure-row-${row.id}`}>
                  <TableCell>
                    <Link
                      to={`/inventory/structure/${row.id}`}
                      state={{ structureName: row.structureName } satisfies StructureLinkState}
                    >
                      {name}
                    </Link>
                    {row.archived && (
                      <Tag type="gray" size="sm" className="structure-search__archived">
                        Archived
                      </Tag>
                    )}
                  </TableCell>
                  <TableCell>
                    {/* A link within CBR, so no Launch icon: middle-click opens a new tab. */}
                    {row.siteId ? (
                      <Link to={`/inventory/site/${row.siteId}`}>{row.siteId}</Link>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  {/* The district's code alone ("DCC"), as the design has it. */}
                  <TableCell>{orDash(row.orgUnitCode)}</TableCell>
                  <TableCell>{orDash(roadNameCase(row.forestServiceRoad))}</TableCell>
                  <TableCell className="structure-search__numeric">
                    {orDash(row.kilometres)}
                  </TableCell>
                  <TableCell>{orDash(row.crossingName)}</TableCell>
                  <TableCell>{orDash(row.structureTypeClass)}</TableCell>
                  <TableCell>
                    {orDash([row.forestFileId, row.roadSectionId].filter(Boolean).join('-'))}
                  </TableCell>
                  <TableCell>{orDash(maintainer(row))}</TableCell>
                  {canAct && (
                    <TableCell className="structure-search__actions">
                      {/* The structure each acts on is read out to a screen reader. */}
                      {row.archived ? (
                        <Button
                          kind="ghost"
                          size="sm"
                          renderIcon={Undo}
                          data-testid={`structure-unarchive-${row.id}`}
                          onClick={() => onUnarchive?.(row)}
                        >
                          Unarchive <span className="cds--visually-hidden">structure {name}</span>
                        </Button>
                      ) : (
                        <Button
                          kind="ghost"
                          size="sm"
                          renderIcon={Archive}
                          data-testid={`structure-archive-${row.id}`}
                          onClick={() => onArchive?.(row)}
                        >
                          Archive <span className="cds--visually-hidden">structure {name}</span>
                        </Button>
                      )}
                      <Button
                        kind="danger--ghost"
                        size="sm"
                        renderIcon={TrashCan}
                        data-testid={`structure-delete-${row.id}`}
                        onClick={() => onDelete?.(row)}
                      >
                        Delete <span className="cds--visually-hidden">structure {name}</span>
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      <Pagination
        data-testid="structure-search-pagination"
        page={page}
        pageSize={pageSize}
        pageSizes={[20, 50, 100]}
        totalItems={totalItems}
        onChange={({ page: nextPage, pageSize: nextPageSize }) =>
          onPageChange({ page: nextPage, pageSize: nextPageSize })
        }
      />
    </SearchResultsFrame>
  );
};

export default StructureSearchResults;
