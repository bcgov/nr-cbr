import { Search as SearchIcon } from '@carbon/icons-react';
import {
  Button,
  DataTableSkeleton,
  Pagination,
  InlineNotification,
  Select,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextInput,
} from '@carbon/react';
import { useCallback, useState, type FC, type KeyboardEvent } from 'react';

import SortableHeader, { ResetSort } from '@/components/core/SortableHeader';
import { Modal } from '@/components/Modal';

import type {
  RoadSearchCriteria,
  RoadSearchResult,
  RoadSort,
  RoadSortColumn,
} from '@/services/road.service';

import { useForestDistricts } from '@/hooks/useConfiguration';
import { useRoadSearch, useRoadTenureTypes } from '@/hooks/useRoadSearch';
import {
  EMPTY_ROAD_CRITERIA,
  isRoadLookupUnavailable,
  ROAD_LOOKUP_UNAVAILABLE,
} from '@/services/road.service';
import { apiErrorMessage } from '@/utils/apiError';
import { effectiveSort } from '@/utils/headerSort';
import { roadNameCase } from '@/utils/roadName';

import './index.scss';

/**
 * Rows per page.
 *
 * <p>Fifteen fits the dialog without it scrolling on a laptop, which is the point of paging a
 * lookup: the user is scanning for one road, and a list they have to scroll past the Search button
 * to read is harder to scan than a short one they can step through.
 */
const ROADS_PER_PAGE = 15;

/** The server bounds a page at two hundred rows, so nothing above that is worth offering. */
const ROAD_PAGE_SIZES = [15, 50, 100];

/**
 * The five columns, in legacy's order — each sorts by its header. District where legacy showed the
 * client: LRMOPS's client name is not kept up to date (business, 2026-11-26).
 */
const COLUMNS: { column: RoadSortColumn; label: string }[] = [
  { column: 'FOREST_SERVICE_ROAD', label: 'Forest Service Road' },
  { column: 'PROJECT_FILE', label: 'Project File ID#' },
  { column: 'BRANCH', label: 'Br.' },
  { column: 'TENURE_TYPE', label: 'Tenure Type' },
  { column: 'DISTRICT', label: 'District' },
];

/**
 * The order roads open in: by road name, the API breaking ties by Project File ID# and Br. — shown on
 * the road header.
 */
const ROADS_DEFAULT: RoadSort = [{ column: 'FOREST_SERVICE_ROAD', direction: 'ASC' }];

type Props = {
  /** A road was chosen — the two halves of the pair the site form records. */
  onSelect: (road: RoadSearchResult) => void;
  onClose: () => void;
};

/**
 * The Project File ID# lookup: search for a road, pick one, and the form takes the pair.
 *
 * <p>Replaces legacy's `showRoadSearch()`, which opens a **second browser window** —
 * `window.open(…, '_blank', 'height=350, width=550, toolbar=0')` — and writes back into the opener
 * through `window.opener.$('SiteForm')`. A popup is blocked by default in every current browser,
 * is unreachable on a phone, and leaves the form it is editing behind an unrelated window.
 *
 * <p><b>Mounted only while open</b>, by the page. Every opening therefore starts clean, which is
 * what a dialog should do — one that reopens holding the last search answers a question the user
 * has not asked, against a form that has moved on since.
 *
 * <p><b>Searched on demand, not as the user types.</b> The criteria are partial matches over every
 * road section in LRMOPS; a keystroke-driven search would run the widest
 * possible query most often. Legacy has a Search button for the same reason, and this keeps it.
 *
 * <p><b>Paged on the server</b>, as Site Search and Inspection Search are. Legacy stops at two
 * hundred roads and says "Search returned 200 or more records, 200 shown"; asking for one page at a
 * time puts every match within reach and lets the dialog give the true count.
 */
const RoadSearchModal: FC<Props> = ({ onSelect, onClose }) => {
  const [criteria, setCriteria] = useState<RoadSearchCriteria>(EMPTY_ROAD_CRITERIA);
  const tenureTypes = useRoadTenureTypes();
  const districts = useForestDistricts();
  /** One-based, as Carbon's Pagination counts. */
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(ROADS_PER_PAGE);
  /** The header sorted by — none at first, so legacy's order. */
  const [sort, setSort] = useState<RoadSort>([]);
  /** A new sort starts again at the first page. */
  const sortBy = (next: RoadSort) => {
    setSort(next);
    setPage(1);
  };
  /**
   * The criteria as last submitted, kept apart from the form's live state so that typing does not
   * search — see `useRoadSearch`. `null` until the first press of Search.
   */
  const [submitted, setSubmitted] = useState<RoadSearchCriteria | null>(null);

  const results = useRoadSearch(submitted, page - 1, pageSize, effectiveSort(sort, ROADS_DEFAULT));

  const update = useCallback(
    (field: keyof RoadSearchCriteria, value: string) =>
      setCriteria((current) => ({ ...current, [field]: value })),
    [],
  );

  const text = (field: keyof RoadSearchCriteria, labelText: string, maxLength: number) => (
    <TextInput
      id={`road-search-${field}`}
      data-testid={`road-search-${field}`}
      labelText={labelText}
      maxLength={maxLength}
      value={criteria[field]}
      onChange={(event) => update(field, event.target.value)}
    />
  );

  const rows = results.data?.content ?? [];
  const total = results.data?.totalElements ?? 0;

  return (
    <Modal
      open
      modalHeading="Road Search"
      passiveModal
      size="lg"
      aria-label="Road Search"
      onRequestClose={onClose}
    >
      <form
        className="road-search__form"
        data-testid="road-search-form"
        onSubmit={(event) => {
          event.preventDefault();
          // Back to the first page: page 7 of the previous answer is an empty table in this one.
          setPage(1);
          setSubmitted(criteria);
        }}
      >
        <div className="road-search__criteria">
          {text('forestServiceRoad', 'Forest Service Road', 35)}
          <div className="road-search__paired">
            {text('forestFileId', 'Project File ID#', 10)}
            {text('roadSectionId', 'Br.', 30)}
          </div>
          {/* LRMOPS's road tenure types, with their descriptions (business, 2026-11-23) — where
              legacy printed a key to four FTA codes beside a text box. */}
          <Select
            id="road-search-tenureType"
            data-testid="road-search-tenureType"
            labelText="Tenure Type"
            disabled={tenureTypes.isPending}
            invalid={tenureTypes.isError}
            invalidText={
              isRoadLookupUnavailable(tenureTypes.error)
                ? ROAD_LOOKUP_UNAVAILABLE
                : 'The tenure types could not be loaded.'
            }
            value={criteria.tenureType}
            onChange={(event) => update('tenureType', event.target.value)}
          >
            <SelectItem value="" text="Any" />
            {(tenureTypes.data ?? []).map((type) => (
              <SelectItem
                key={type.code}
                value={type.code}
                text={type.description ? `${type.code} - ${type.description}` : type.code}
              />
            ))}
          </Select>
          {/* The Forest District, where legacy asked for the client: LRMOPS's client name is the
              tenure holder's when the tenure was created, not updated when the road changes hands
              (business, 2026-11-26). The same list as the site's Forest District. */}
          <Select
            id="road-search-district"
            data-testid="road-search-district"
            labelText="District"
            disabled={districts.isPending}
            invalid={districts.isError}
            invalidText="The districts could not be loaded."
            value={criteria.district}
            onChange={(event) => update('district', event.target.value)}
          >
            <SelectItem value="" text="Any" />
            {(districts.data ?? []).map((unit) => (
              <SelectItem
                key={unit.orgUnitNo}
                value={unit.orgUnitNo}
                text={
                  unit.orgUnitName ? `${unit.orgUnitCode} - ${unit.orgUnitName}` : unit.orgUnitCode
                }
              />
            ))}
          </Select>
          <div className="road-search__actions">
            <Button kind="tertiary" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button
              kind="primary"
              type="submit"
              renderIcon={SearchIcon}
              data-testid="road-search-submit"
              disabled={results.isFetching}
            >
              Search
            </Button>
          </div>
        </div>
      </form>

      {results.isError && (
        <InlineNotification
          kind="error"
          lowContrast
          hideCloseButton
          title="The search could not be run"
          subtitle={
            isRoadLookupUnavailable(results.error)
              ? ROAD_LOOKUP_UNAVAILABLE
              : apiErrorMessage(results.error, 'Try again, or narrow the criteria.')
          }
          data-testid="road-search-error"
        />
      )}

      {submitted !== null && results.isPending && (
        <DataTableSkeleton
          role="progressbar"
          aria-label="Searching"
          data-testid="road-search-loading"
          columnCount={5}
          rowCount={4}
          showHeader={false}
          showToolbar={false}
        />
      )}

      {results.isSuccess && (
        <TableContainer
          // The true total, which the server counts for every search. Legacy could only say
          // "200 or more records" here, because its cap stopped it counting.
          title={`${total} road${total === 1 ? '' : 's'} found`}
          className="bordered-table"
          data-testid="road-search-results"
        >
          <ResetSort sort={sort} onSortChange={sortBy} data-testid="road-search-reset-sort" />
          <Table useZebraStyles size="sm">
            <TableHead>
              <TableRow>
                {/* On the server, not the page: the roads are paged there, so sorting only the
                    rows on screen would order fifteen of them and call it sorted. */}
                {COLUMNS.map(({ column, label }) => (
                  <SortableHeader
                    key={column}
                    column={column}
                    sort={sort}
                    onSortChange={sortBy}
                    defaultSort={ROADS_DEFAULT}
                    data-testid={`road-search-sort-${column}`}
                  >
                    {label}
                  </SortableHeader>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5}>No roads found.</TableCell>
                </TableRow>
              ) : (
                rows.map((road) => (
                  /* The whole row picks the road, because the whole row is what the user is
                     reading — scanning the tenure type or the district and then having to travel
                     back to the first cell to act on it is work the dialog can spare them.

                     The row is a convenience for a mouse and nothing more: a <tr> cannot be
                     focused or activated from a keyboard, and giving it a role that could would
                     cost the table its own semantics. The button in the first cell stays as the
                     real control, which is what a keyboard and a screen reader use. */
                  <TableRow
                    key={`${road.forestFileId}-${road.roadSectionId}`}
                    className="road-search__row"
                    data-testid={`road-search-row-${road.forestFileId}-${road.roadSectionId}`}
                    // Focusable, so the row is reachable without a mouse. `tabIndex` on a `<tr>`
                    // costs the table none of its semantics — a screen reader still announces a
                    // row and its columns — where `role="button"` would have replaced them.
                    tabIndex={0}
                    onClick={() => onSelect(road)}
                    onKeyDown={(event: KeyboardEvent) => {
                      // Enter and Space, the two keys that activate anything else on the page.
                      // Space would otherwise scroll the dialog out from under the user.
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onSelect(road);
                      }
                    }}
                  >
                    {/* Plain text. The whole row is the control, so underlining one cell of it
                        promised something narrower than the truth — and read as a link, which
                        this has never been: picking a road fills in the form behind the dialog
                        rather than going anywhere. */}
                    <TableCell>
                      {roadNameCase(road.forestServiceRoad) ||
                        `${road.forestFileId}-${road.roadSectionId}`}
                    </TableCell>
                    <TableCell>{road.forestFileId}</TableCell>
                    <TableCell>{road.roadSectionId}</TableCell>
                    <TableCell>{road.tenureType}</TableCell>
                    <TableCell>{road.districts.join(', ')}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <Pagination
            data-testid="road-search-pagination"
            page={page}
            pageSize={pageSize}
            pageSizes={ROAD_PAGE_SIZES}
            totalItems={total}
            onChange={({ page: nextPage, pageSize: nextPageSize }) => {
              setPage(nextPage);
              setPageSize(nextPageSize);
            }}
          />
        </TableContainer>
      )}
    </Modal>
  );
};

export default RoadSearchModal;
