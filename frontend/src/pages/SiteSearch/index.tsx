import { Column, Grid, InlineNotification } from '@carbon/react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import DestructiveModal from '@/components/core/DestructiveModal';
import PageTitle from '@/components/core/PageTitle';
import {
  ResultsNotice,
  SearchEmptyState,
  SearchResultsFrame,
} from '@/components/core/SearchResults';

import SiteSearchCriteriaForm, { type CodeTables } from './SiteSearchCriteria';
import SiteSearchResults from './SiteSearchResults';
import {
  DEFAULT_SORT,
  EMPTY_CRITERIA,
  type SiteSearchCriteria,
  type SiteSearchResult,
  type SiteSort,
} from './types';

import './siteSearch.scss';

import type { ResultsNoticeValue } from '@/components/core/SearchResults/messages';
import type { FC } from 'react';

import { useAuthorization } from '@/hooks/useAuthorization';
import {
  useAreas,
  useBusinessAreas,
  useForestDistricts,
  useManagementAreas,
  useSiteReferenceDataState,
  useSiteStatusCodes,
  useSiteTypeCodes,
  useSpecialAccessCodes,
  useStructureInspectionStatusCodes,
} from '@/hooks/useConfiguration';
import { useDeleteSite, useSiteSearch } from '@/hooks/useSiteSearch';
import { apiErrorMessage } from '@/utils/apiError';
import { toSortOrder } from '@/utils/headerSort';
import { effectiveSort } from '@/utils/headerSort';
import { areasAfterDistrictChange, restoreCriteria } from '@/utils/multiSelect';
import { readSessionState, writeSessionState } from '@/utils/sessionState';

/**
 * Site Search — the first screen of the Inventory section.
 *
 * <p>Legacy equivalent: `showSiteSearch.do` → `SiteSearchAction` → `site_search.jsp`, gated on the
 * `/showSiteSearch` privilege, which every role that can read holds.
 *
 * <p>The search runs against `/api/v1/sites/search`, which is a JPA Specification rather than the
 * legacy `CBR.FIND_SITES_BY_CRITERIA` — see `SiteSearchSpecifications` for the two places the
 * results deliberately differ from legacy. Paging and ordering are the server's.
 *
 * <p>Deleting a site is a hard delete and cannot be undone — see `SiteService.delete`. It is
 * reachable only to a role holding the destructive capability, and only behind a confirmation.
 */
/** Where the page keeps its search for the tab. */
export const SITE_SEARCH_STATE_KEY = 'cbr.siteSearch';

/** What is kept, so leaving for a site and coming back finds the search as it was left. */
type SavedSiteSearch = {
  criteria: SiteSearchCriteria;
  submitted: SiteSearchCriteria | null;
  page: number;
  pageSize: number;
  sort: SiteSort;
};

/**
 * The search kept for this tab, if any. Criteria are laid over the empty set, so a search saved
 * before a criterion was added still restores, with the new one blank.
 */
const restoreSearch = (): SavedSiteSearch | null => {
  const saved = readSessionState<Partial<SavedSiteSearch>>(SITE_SEARCH_STATE_KEY);
  if (!saved) return null;
  return {
    // restoreCriteria also turns a filter saved as one value, before it became a multi-select, into
    // a list of that value.
    criteria: restoreCriteria(EMPTY_CRITERIA, saved.criteria ?? null),
    submitted: saved.submitted ? restoreCriteria(EMPTY_CRITERIA, saved.submitted) : null,
    page: saved.page ?? 1,
    pageSize: saved.pageSize ?? 20,
    // A search kept before sorting by several columns holds one; it restores as a list of one.
    sort: toSortOrder(saved.sort),
  };
};

const SiteSearchPage: FC = () => {
  const { canDelete } = useAuthorization();
  /** What the last delete said, above the results until closed or the next search. */
  const [notice, setNotice] = useState<ResultsNoticeValue | null>(null);

  // The last search in this tab comes back with the page — through the breadcrumb, the side nav or
  // Back — so a user who opened a site from the results can return to them. Reset forgets it.
  const [restored] = useState(restoreSearch);
  const [criteria, setCriteria] = useState<SiteSearchCriteria>(
    restored?.criteria ?? EMPTY_CRITERIA,
  );
  /**
   * The criteria the current results belong to — a snapshot taken when Search was pressed.
   *
   * <p>Kept apart from the live form state on purpose. The query is keyed on this, so binding it to
   * the form would run a search on every keystroke; and editing a field after a search would
   * silently change what the visible results claim to be. `null` means no search has been run,
   * which is what keeps the results table off the screen entirely.
   */
  const [submitted, setSubmitted] = useState<SiteSearchCriteria | null>(
    restored?.submitted ?? null,
  );
  const [page, setPage] = useState(restored?.page ?? 1);
  const [pageSize, setPageSize] = useState(restored?.pageSize ?? 20);
  /** The header the results are sorted by. Kept across new searches; cleared by Reset. */
  const [sort, setSort] = useState<SiteSort>(restored?.sort ?? []);

  useEffect(() => {
    writeSessionState(SITE_SEARCH_STATE_KEY, {
      criteria,
      submitted,
      page,
      pageSize,
      sort,
    } satisfies SavedSiteSearch);
  }, [criteria, submitted, page, pageSize, sort]);
  const [pendingDelete, setPendingDelete] = useState<SiteSearchResult | null>(null);
  /**
   * Incremented by {@link reset}, to remount the one control that cannot be cleared by emptying the
   * criteria — see the `resetToken` prop on the criteria form.
   */
  const [resetToken, setResetToken] = useState(0);
  /**
   * Why the last delete was refused, if it was.
   *
   * <p>Held on the page rather than read from the mutation, because the modal closes on failure and
   * the mutation's error would go with it. The server's sentence is shown verbatim: a 409 names
   * what still references the site, and archived structures and close-proximity inspections are
   * both invisible from this table.
   */

  // Carbon's Pagination is one-based; the backend, like Spring Data, is zero-based.
  // The user's sort, or the visible default (Site # ascending) while they have none.
  const results = useSiteSearch(submitted, page - 1, pageSize, effectiveSort(sort, DEFAULT_SORT));
  const deleteSite = useDeleteSite();

  const siteStatusCodes = useSiteStatusCodes();
  const structureInspectionStatusCodes = useStructureInspectionStatusCodes();
  const specialAccessCodes = useSpecialAccessCodes();
  const siteTypeCodes = useSiteTypeCodes();
  const areas = useAreas();
  const forestDistricts = useForestDistricts();
  // Management areas are the former districts inside the selected one, so this refetches — under
  // its own cache key — whenever Forest District changes, and does not run at all until one is
  // picked. Legacy does the same by posting the form back on change.
  const managementAreas = useManagementAreas(criteria.orgUnit);
  const businessAreas = useBusinessAreas();

  const referenceData = useSiteReferenceDataState();

  /**
   * A failed lookup falls back to an empty list rather than blocking the form: every criterion is
   * optional, so a search still runs without a Status or Site Type filter. The failure is surfaced
   * below instead — an empty dropdown with no explanation reads as "there are none".
   */
  const codeTables = useMemo<CodeTables>(
    () => ({
      siteStatusCodes: siteStatusCodes.data ?? [],
      structureInspectionStatusCodes: structureInspectionStatusCodes.data ?? [],
      specialAccessCodes: specialAccessCodes.data ?? [],
      siteTypeCodes: siteTypeCodes.data ?? [],
      areas: areas.data ?? [],
      forestDistricts: forestDistricts.data ?? [],
      managementAreas: managementAreas.data ?? [],
      businessAreas: businessAreas.data ?? [],
    }),
    [
      siteStatusCodes.data,
      structureInspectionStatusCodes.data,
      specialAccessCodes.data,
      siteTypeCodes.data,
      areas.data,
      forestDistricts.data,
      managementAreas.data,
      businessAreas.data,
    ],
  );

  const updateCriteria = useCallback(
    <K extends keyof SiteSearchCriteria>(field: K, value: SiteSearchCriteria[K]) => {
      setCriteria((current) => ({
        ...current,
        [field]: value,
        // Changing the districts changes which management areas exist. Removing one clears the
        // areas picked — one of them may be the removed district's, a filter the user could no
        // longer see in the list; adding one keeps them. See areasAfterDistrictChange.
        ...(field === 'orgUnit'
          ? {
              managementOrgUnit: areasAfterDistrictChange(
                current.orgUnit,
                value as string[],
                current.managementOrgUnit,
              ),
            }
          : {}),
      }));
    },
    [],
  );

  const search = useCallback(() => {
    // Back to page one: the previous page number belongs to the previous result set, and page 4 of
    // a search that now matches twelve sites is an empty table.
    setPage(1);
    setSubmitted(criteria);
    setNotice(null);
  }, [criteria]);

  const reset = useCallback(() => {
    setCriteria(EMPTY_CRITERIA);
    setSubmitted(null);
    setPage(1);
    setSort([]);
    setResetToken((token) => token + 1);
    setNotice(null);
  }, []);

  return (
    // PageTitle renders its own <Column>, so the page owns the <Grid>. Everything else sits in one
    // full-width column and lays itself out with CSS grid.
    <Grid fullWidth className="default-grid site-search-grid">
      <PageTitle title="Site Search" subtitle="Find a site and open its record" />

      {/* The Column itself is conditional, not just its contents. Rendered around `null` it is
          still a grid item, so the page paid `.default-grid`'s row-gap twice — once above the empty
          row and once below — and the form sat an extra 2.5rem below the page title for a notice
          that was not there.

          This is what is left of the "not connected yet" notice that lived here while the search
          was a stub. That one was true then and is not now; leaving it would have told users their
          real results were fake. */}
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
            data-testid="site-search-codes-error"
          />
        </Column>
      )}

      <Column sm={4} md={8} lg={16}>
        <SiteSearchCriteriaForm
          criteria={criteria}
          codeTables={codeTables}
          codeTablesLoading={referenceData.isLoading}
          managementAreasLoading={managementAreas.isFetching}
          onChange={updateCriteria}
          resetToken={resetToken}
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
            testId="site-search-notice"
          />
          {results.isError ? (
            <SearchResultsFrame>
              <SearchEmptyState
                error
                title="Site search unavailable"
                message="Unable to retrieve site search results. Try again."
                testId="site-search-error"
              />
            </SearchResultsFrame>
          ) : (
            <SiteSearchResults
              results={results.data?.content ?? []}
              totalItems={results.data?.totalElements ?? 0}
              loading={results.isPending || results.isPlaceholderData}
              page={page}
              pageSize={pageSize}
              canDelete={canDelete}
              onPageChange={({ page: nextPage, pageSize: nextPageSize }) => {
                setPage(nextPage);
                setPageSize(nextPageSize);
              }}
              onDelete={setPendingDelete}
              sort={sort}
              onSortChange={(next) => {
                setSort(next);
                // Back to page one: page 4 in one order is a different twenty sites in another.
                setPage(1);
              }}
            />
          )}
        </Column>
      )}

      {/* Legacy uses a bare window.confirm(). A modal instead, but the same contract: the delete is
          confirmed before it runs, and it is only reachable by a role that holds /deleteSite. */}
      <DestructiveModal
        open={pendingDelete !== null}
        title="Delete site"
        message={
          `Are you sure you would like to delete site ${pendingDelete?.id ?? ''}? ` +
          'This cannot be undone.'
        }
        confirmButtonText="Delete"
        loading={deleteSite.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          const site = pendingDelete;
          if (site === null) {
            return;
          }
          deleteSite.mutate(site.id, {
            onSuccess: () => {
              setPendingDelete(null);
              setNotice({ kind: 'success', title: `Site ${site.id} deleted` });
            },
            onError: (error) => {
              setPendingDelete(null);
              // Above the results, announced: the row is still there, and the server's sentence
              // says what is in the way.
              setNotice({
                kind: 'error',
                title: `Site ${site.id} was not deleted`,
                subtitle: apiErrorMessage(
                  error,
                  `Site ${site.id} could not be deleted. Try again, or contact support if this continues.`,
                ),
              });
            },
          });
        }}
      />
    </Grid>
  );
};

export default SiteSearchPage;
