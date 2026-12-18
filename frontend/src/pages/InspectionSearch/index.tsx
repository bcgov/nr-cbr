import { Column, Grid, InlineNotification } from '@carbon/react';
import { useCallback, useMemo, useState } from 'react';

import DestructiveModal from '@/components/core/DestructiveModal';
import PageTitle from '@/components/core/PageTitle';
import {
  ResultsNotice,
  SearchEmptyState,
  SearchResultsFrame,
} from '@/components/core/SearchResults';

import InspectionSearchCriteriaForm, { type CodeTables } from './InspectionSearchCriteria';
import InspectionSearchResults from './InspectionSearchResults';
import {
  DEFAULT_SORT,
  EMPTY_CRITERIA,
  type InspectionSearchCriteria,
  type InspectionSearchResult,
  type InspectionSort,
} from './types';

import './inspectionSearch.scss';

import type { ResultsNoticeValue } from '@/components/core/SearchResults/messages';
import type { FC } from 'react';

import { inspectionDeleteEnabled } from '@/config/features';
import { useAuthorization } from '@/hooks/useAuthorization';
import {
  useAreas,
  useBusinessAreas,
  useForestDistricts,
  useInspectionReferenceDataState,
  useInspectionReportStatusCodes,
  useInspectionTypeCodes,
  useInspectionReviewers,
  useManagementAreas,
  useStructureTypeClassCodes,
} from '@/hooks/useConfiguration';
import { useDeleteInspection, useInspectionSearch } from '@/hooks/useInspectionSearch';
import { apiErrorMessage } from '@/utils/apiError';
import { effectiveSort } from '@/utils/headerSort';
import { areasAfterDistrictChange } from '@/utils/multiSelect';

/**
 * Inspection Search — the first screen of the Inspection section.
 *
 * <p>Legacy equivalent: `showInspectionSearch.do` → `InspectionSearchAction` →
 * `inspection_search.jsp`, gated on the `/showInspectionSearch` privilege, which every role that
 * can read holds.
 *
 * <p>The search runs against {@code /api/v1/inspections/search}. What each criterion means, and the
 * four places the query diverges from the legacy stored procedure, are documented on the backend's
 * `InspectionSearchSpecifications` rather than repeated here.
 *
 * <p>All seven dropdowns are live off `/api/v1/configuration`. Six are code tables; Reviewed By is
 * everyone FAM has granted `CBR_INSPECTION_REVIEWER`, which the backend reads from CSS
 * (cbr-inspection-reviewer.local.md §10).
 *
 * <p><b>Delete marks the inspection Deleted</b> — final, nothing removed. Offered here on an `OFL`
 * row, which has no page of its own to delete it from, and to a P.Eng only; any other inspection is
 * deleted from the ⋯ on its page. A Deleted one stays findable here, by its status.
 */
const InspectionSearchPage: FC = () => {
  /** Deleting an inspection is a P.Eng's (2026-12-16) — no longer Level 2's, as in legacy. */
  const { isPeng } = useAuthorization();
  /** What the last delete said, above the results until closed or the next search. */
  const [notice, setNotice] = useState<ResultsNoticeValue | null>(null);

  const [criteria, setCriteria] = useState<InspectionSearchCriteria>(EMPTY_CRITERIA);
  /**
   * The criteria the current results belong to — a snapshot taken when Search was pressed, kept
   * apart from the live form state so that editing a field after a search does not silently change
   * what the visible results claim to be. `null` means no search has been run, which is what keeps
   * the results table off the screen entirely.
   */
  const [submitted, setSubmitted] = useState<InspectionSearchCriteria | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  /** The header the results are sorted by. Kept across new searches; cleared by Reset. */
  const [sort, setSort] = useState<InspectionSort>([]);
  const [pendingDelete, setPendingDelete] = useState<InspectionSearchResult | null>(null);

  const structureTypeClassCodes = useStructureTypeClassCodes();
  const inspectionTypeCodes = useInspectionTypeCodes();
  const inspectionReportStatusCodes = useInspectionReportStatusCodes();
  const businessAreas = useBusinessAreas();
  const areas = useAreas();
  const forestDistricts = useForestDistricts();
  // Management areas are the former districts inside the selected one, so this refetches — under
  // its own cache key — whenever Forest District changes, and does not run at all until one is
  // picked. Legacy does the same by posting the whole form back on change.
  const managementAreas = useManagementAreas(criteria.orgUnitNo);
  const inspectionReviewers = useInspectionReviewers();
  const referenceData = useInspectionReferenceDataState();

  // `page` is 1-based because Carbon's Pagination is; the backend is 0-based, so the conversion
  // happens here rather than either side pretending otherwise.
  // The user's sort, or the visible default (Site # ascending) while they have none.
  const results = useInspectionSearch(
    submitted,
    page - 1,
    pageSize,
    effectiveSort(sort, DEFAULT_SORT),
  );
  const deleteInspection = useDeleteInspection();

  /**
   * A failed lookup falls back to an empty list rather than blocking the form: every criterion is
   * optional on its own, so a search still runs without a district filter. The failure is surfaced
   * below instead — an empty dropdown with no explanation reads as "there are none".
   */
  const codeTables = useMemo<CodeTables>(
    () => ({
      inspectionReviewers: inspectionReviewers.data ?? [],
      structureTypeClassCodes: structureTypeClassCodes.data ?? [],
      inspectionTypeCodes: inspectionTypeCodes.data ?? [],
      inspectionReportStatusCodes: inspectionReportStatusCodes.data ?? [],
      businessAreas: businessAreas.data ?? [],
      areas: areas.data ?? [],
      forestDistricts: forestDistricts.data ?? [],
      managementAreas: managementAreas.data ?? [],
    }),
    [
      structureTypeClassCodes.data,
      inspectionTypeCodes.data,
      inspectionReportStatusCodes.data,
      businessAreas.data,
      areas.data,
      forestDistricts.data,
      managementAreas.data,
      inspectionReviewers.data,
    ],
  );

  const updateCriteria = useCallback(
    <K extends keyof InspectionSearchCriteria>(field: K, value: InspectionSearchCriteria[K]) => {
      setCriteria((current) => ({
        ...current,
        [field]: value,
        // Changing the districts changes which management areas exist. Removing one clears the
        // areas picked — one may be the removed district's, a filter the user could no longer see
        // in the list; adding one keeps them. See areasAfterDistrictChange.
        ...(field === 'orgUnitNo'
          ? {
              managementOrgUnitNo: areasAfterDistrictChange(
                current.orgUnitNo,
                value as string[],
                current.managementOrgUnitNo,
              ),
            }
          : {}),
      }));
    },
    [],
  );

  const search = useCallback(() => {
    // Back to page one: the previous page number belongs to the previous result set, and page 4 of
    // a search that now matches twelve inspections is an empty table.
    setPage(1);
    setSubmitted(criteria);
    setNotice(null);
  }, [criteria]);

  const reset = useCallback(() => {
    setCriteria(EMPTY_CRITERIA);
    setSubmitted(null);
    setPage(1);
    setSort([]);
    setNotice(null);
  }, []);

  return (
    // PageTitle renders its own <Column>, so the page owns the <Grid>. Everything else sits in one
    // full-width column and lays itself out with CSS grid.
    <Grid fullWidth className="default-grid">
      {/* No `experimental` tag. The screen searches, pages, sorts and deletes against real
          endpoints, so an "Under construction" badge would now be telling users not to trust
          results that are correct. The one filter that is still unfinished says so on itself —
          Reviewed By is disabled with a reason — which is a claim about that control rather than
          about the page. */}
      <PageTitle title="Inspection Search" subtitle="Find inspections and check their status" />

      {referenceData.isError && (
        <Column sm={4} md={8} lg={16}>
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title="Some filters could not be loaded"
            subtitle={
              'One or more of the dropdown lists is unavailable, so those filters are empty. ' +
              'Every other criterion still works.'
            }
            data-testid="inspection-search-codes-error"
          />
        </Column>
      )}

      <Column sm={4} md={8} lg={16}>
        <InspectionSearchCriteriaForm
          criteria={criteria}
          codeTables={codeTables}
          codeTablesLoading={referenceData.isLoading}
          managementAreasLoading={managementAreas.isFetching}
          onChange={updateCriteria}
          onSearch={search}
          onReset={reset}
        />
      </Column>

      {/* Legacy renders the results block only after a search (`<c:if test="${search}">`), so an
          untouched page is the form alone rather than an empty table implying zero matches. */}
      {submitted !== null && (
        <Column sm={4} md={8} lg={16}>
          <ResultsNotice
            notice={notice}
            onClose={() => setNotice(null)}
            testId="inspection-search-notice"
          />
          {results.isError ? (
            <SearchResultsFrame>
              <SearchEmptyState
                error
                title="Inspection search unavailable"
                message="Unable to retrieve inspection search results. Try again."
                testId="inspection-search-error"
              />
            </SearchResultsFrame>
          ) : (
            <InspectionSearchResults
              results={results.data?.content ?? []}
              totalItems={results.data?.totalElements ?? 0}
              loading={results.isPending || results.isPlaceholderData}
              page={page}
              pageSize={pageSize}
              canDelete={inspectionDeleteEnabled() && isPeng}
              onPageChange={({ page: nextPage, pageSize: nextPageSize }) => {
                setPage(nextPage);
                setPageSize(nextPageSize);
              }}
              onDelete={setPendingDelete}
              sort={sort}
              onSortChange={(next) => {
                setSort(next);
                // Back to page one: page 4 in one order is a different twenty rows in another.
                setPage(1);
              }}
            />
          )}
        </Column>
      )}

      {/* As Delete inspection on an inspection's page (INS-13): it is marked Deleted, which is
          final. */}
      <DestructiveModal
        open={pendingDelete !== null}
        title={`Delete offline inspection ${pendingDelete?.id ?? ''}?`}
        message="This action cannot be undone."
        confirmButtonText="Delete"
        loading={deleteInspection.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          const inspection = pendingDelete;
          if (inspection === null) {
            return;
          }
          deleteInspection.mutate(inspection.id, {
            onSuccess: () => {
              setPendingDelete(null);
              setNotice({ kind: 'success', title: `Inspection ${inspection.id} deleted` });
            },
            onError: (error) => {
              setPendingDelete(null);
              // Above the results, announced: the row is still there, and the server's sentence
              // says what is in the way — a 409 means the inspection stopped being offline while
              // the results were on screen, and the status it names is how the user learns that.
              setNotice({
                kind: 'error',
                title: `Inspection ${inspection.id} was not deleted`,
                subtitle: apiErrorMessage(
                  error,
                  `Inspection ${inspection.id} could not be deleted. Try again, or contact support ` +
                    'if this continues.',
                ),
              });
            },
          });
        }}
      />
    </Grid>
  );
};

export default InspectionSearchPage;
