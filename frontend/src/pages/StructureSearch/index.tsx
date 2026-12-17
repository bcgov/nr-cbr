import { Column, Grid, InlineNotification } from '@carbon/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import DestructiveModal from '@/components/core/DestructiveModal';
import PageTitle from '@/components/core/PageTitle';
import {
  ResultsNotice,
  SearchEmptyState,
  SearchResultsFrame,
} from '@/components/core/SearchResults';

import { blockedSentence } from './deleteBlockers';
import StructureSearchCriteriaForm, { type CodeTables } from './StructureSearchCriteria';
import StructureSearchResults from './StructureSearchResults';
import {
  DEFAULT_SORT,
  EMPTY_CRITERIA,
  type StructureSearchCriteria,
  type StructureSearchResult,
  type StructureSort,
} from './types';

import './structureSearch.scss';

import type { ResultsNoticeValue } from '@/components/core/SearchResults/messages';
import type { FC } from 'react';

import { useAuthorization } from '@/hooks/useAuthorization';
import {
  useAllBuiltByCodes,
  useAreas,
  useBusinessAreas,
  useCulvertTypeCodes,
  useForestDistricts,
  useManagementAreas,
  useSiteStatusCodes,
  useSiteTypeCodes,
  useSpecialAccessCodes,
  useSpecialEquipmentCodes,
  useStructureCurbTypeCodes,
  useStructureReferenceDataState,
  useStructureTypeClassCodes,
  useSuperstructureTypeCodes,
} from '@/hooks/useConfiguration';
import {
  useArchiveStructures,
  useDeleteStructure,
  useStructureSearch,
  useUnarchiveStructures,
} from '@/hooks/useStructureSearch';
import { apiErrorMessage } from '@/utils/apiError';
import { toSortOrder } from '@/utils/headerSort';
import { effectiveSort } from '@/utils/headerSort';
import { areasAfterDistrictChange, restoreCriteria } from '@/utils/multiSelect';
import { readSessionState, writeSessionState } from '@/utils/sessionState';

/**
 * Structure Search — Inventory's third screen, after Add Site.
 *
 * <p>Legacy equivalent: `showStructureSearch.do` → `structure_search.jsp`, gated on
 * `/showStructureSearch`, which every role that can read holds. Archive (or Unarchive) and Delete
 * act on one row at a time, for Level 2 and above.
 *
 * <p>Built the same way as Site Search: the form edits live criteria, Search snapshots them, and
 * the query is keyed on the snapshot. Paging and ordering are the server's — district, road, Br.,
 * km, as legacy orders them.
 */
/** Where the page keeps its search for the tab. */
export const STRUCTURE_SEARCH_STATE_KEY = 'cbr.structureSearch';

/** What is kept, so leaving for a structure and coming back finds the search as it was left. */
type SavedStructureSearch = {
  criteria: StructureSearchCriteria;
  submitted: StructureSearchCriteria | null;
  page: number;
  pageSize: number;
  sort: StructureSort;
};

/**
 * Where the page opens. A site sent by Site Detail's Display Structures (`?siteId=`) wins: it is a
 * new search, run at once for that site, as legacy's `location=site` does. Otherwise the search
 * kept for this tab, its criteria laid over the empty set so one saved before a criterion was added
 * still restores; otherwise blank.
 */
const initialSearch = (siteId: string | null): SavedStructureSearch => {
  if (siteId) {
    const criteria = { ...EMPTY_CRITERIA, siteId };
    return { criteria, submitted: criteria, page: 1, pageSize: 20, sort: [] };
  }
  const saved = readSessionState<Partial<SavedStructureSearch>>(STRUCTURE_SEARCH_STATE_KEY);
  return {
    // A filter saved as one value, before it became a multi-select, restores as a list of it.
    criteria: restoreCriteria(EMPTY_CRITERIA, saved?.criteria ?? null),
    submitted: saved?.submitted ? restoreCriteria(EMPTY_CRITERIA, saved.submitted) : null,
    page: saved?.page ?? 1,
    pageSize: saved?.pageSize ?? 20,
    // A search kept before sorting by several columns holds one; it restores as a list of one.
    sort: toSortOrder(saved?.sort),
  };
};

const StructureSearchPage: FC = () => {
  // Archive, Unarchive and Delete: legacy's `/deleteStructure` gate, Level 2 and above.
  const { canDelete } = useAuthorization();
  // The last search in this tab comes back with the page — through the breadcrumb, the side nav or
  // Back — unless Site Detail sent a site to search. Reset forgets it.
  const [searchParams] = useSearchParams();
  const [initial] = useState(() => initialSearch(searchParams.get('siteId')));
  const [criteria, setCriteria] = useState<StructureSearchCriteria>(initial.criteria);
  /** The criteria the visible results belong to; `null` until the first search. */
  const [submitted, setSubmitted] = useState<StructureSearchCriteria | null>(initial.submitted);
  const [page, setPage] = useState(initial.page);
  const [pageSize, setPageSize] = useState(initial.pageSize);
  const [resetToken, setResetToken] = useState(0);
  /** The header the results are sorted by. Kept across new searches; cleared by Reset. */
  const [sort, setSort] = useState<StructureSort>(initial.sort);

  useEffect(() => {
    writeSessionState(STRUCTURE_SEARCH_STATE_KEY, {
      criteria,
      submitted,
      page,
      pageSize,
      sort,
    } satisfies SavedStructureSearch);
  }, [criteria, submitted, page, pageSize, sort]);
  /** The row an action was asked for, while its confirmation is open. */
  const [pending, setPending] = useState<{
    action: 'archive' | 'unarchive' | 'delete';
    row: StructureSearchResult;
  } | null>(null);
  /** What the last action said, above the results until closed or the next search. */
  const [notice, setNotice] = useState<ResultsNoticeValue | null>(null);
  const archive = useArchiveStructures();
  const unarchive = useUnarchiveStructures();
  const deleteStructure = useDeleteStructure();

  // Carbon's Pagination is one-based; the backend is zero-based.
  // The user's sort, or the visible default (Structure # ascending) while they have none.
  const results = useStructureSearch(
    submitted,
    page - 1,
    pageSize,
    effectiveSort(sort, DEFAULT_SORT),
  );

  const structureTypeClassCodes = useStructureTypeClassCodes();
  const superstructureTypeCodes = useSuperstructureTypeCodes();
  const structureCurbTypeCodes = useStructureCurbTypeCodes();
  const culvertTypeCodes = useCulvertTypeCodes();
  const siteStatusCodes = useSiteStatusCodes();
  const siteTypeCodes = useSiteTypeCodes();
  const specialAccessCodes = useSpecialAccessCodes();
  const specialEquipmentCodes = useSpecialEquipmentCodes();
  const builtByCodes = useAllBuiltByCodes();
  const areas = useAreas();
  const forestDistricts = useForestDistricts();
  const managementAreas = useManagementAreas(criteria.orgUnit);
  const businessAreas = useBusinessAreas();

  const referenceData = useStructureReferenceDataState();

  // A failed lookup is an empty list, not a blocked form — every criterion is optional. The
  // failure is reported above the form instead.
  const codeTables = useMemo<CodeTables>(
    () => ({
      structureTypeClassCodes: structureTypeClassCodes.data ?? [],
      superstructureTypeCodes: superstructureTypeCodes.data ?? [],
      structureCurbTypeCodes: structureCurbTypeCodes.data ?? [],
      culvertTypeCodes: culvertTypeCodes.data ?? [],
      siteStatusCodes: siteStatusCodes.data ?? [],
      siteTypeCodes: siteTypeCodes.data ?? [],
      specialAccessCodes: specialAccessCodes.data ?? [],
      specialEquipmentCodes: specialEquipmentCodes.data ?? [],
      builtByCodes: builtByCodes.data ?? [],
      areas: areas.data ?? [],
      forestDistricts: forestDistricts.data ?? [],
      managementAreas: managementAreas.data ?? [],
      businessAreas: businessAreas.data ?? [],
    }),
    [
      structureTypeClassCodes.data,
      superstructureTypeCodes.data,
      structureCurbTypeCodes.data,
      culvertTypeCodes.data,
      siteStatusCodes.data,
      siteTypeCodes.data,
      specialAccessCodes.data,
      specialEquipmentCodes.data,
      builtByCodes.data,
      areas.data,
      forestDistricts.data,
      managementAreas.data,
      businessAreas.data,
    ],
  );

  const updateCriteria = useCallback(
    <K extends keyof StructureSearchCriteria>(field: K, value: StructureSearchCriteria[K]) => {
      setCriteria((current) => ({
        ...current,
        [field]: value,
        // A management area belongs to one district: removing a district clears the areas picked,
        // which would otherwise apply a filter the user can no longer see; adding one keeps them.
        // See areasAfterDistrictChange.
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

  /**
   * The confirmation for the row's action, and what follows it: the outcome above the results,
   * named by the structure's #. A delete the search already knows is blocked only says why.
   */
  const confirmation = (() => {
    if (!pending) return null;
    const name = pending.row.structureName || pending.row.id;
    const close = () => setPending(null);
    const outcome = (done: 'archived' | 'unarchived' | 'deleted') => ({
      onSuccess: () => {
        close();
        setNotice({ kind: 'success', title: `Structure ${name} ${done}` });
      },
      onError: (error: unknown) => {
        close();
        // The server's sentence says what is in the way; without one, ours.
        setNotice({
          kind: 'error',
          title: `Structure ${name} was not ${done}`,
          subtitle: apiErrorMessage(
            error,
            `Structure ${name} could not be ${done}. Try again, or contact support if this continues.`,
          ),
        });
      },
    });
    const ids = [pending.row.id];

    if (pending.action === 'archive') {
      return (
        <DestructiveModal
          open
          title={`Archive structure ${name}?`}
          message='Archived structures only show in Structure search when "Include archived structures" is selected.'
          confirmButtonText="Archive"
          loading={archive.isPending}
          onCancel={close}
          onConfirm={() => archive.mutate(ids, outcome('archived'))}
        />
      );
    }
    if (pending.action === 'unarchive') {
      return (
        <DestructiveModal
          open
          title={`Unarchive structure ${name}?`}
          message="It will show in Structure search again."
          confirmButtonText="Unarchive"
          confirmKind="primary"
          loading={unarchive.isPending}
          onCancel={close}
          onConfirm={() => unarchive.mutate(ids, outcome('unarchived'))}
        />
      );
    }
    const blockers = pending.row.deleteBlockers ?? [];
    return blockers.length > 0 ? (
      <DestructiveModal
        open
        title={`Delete structure ${name}?`}
        message={blockedSentence(name, blockers)}
        cancelButtonText="Close"
        onCancel={close}
      />
    ) : (
      <DestructiveModal
        open
        title={`Delete structure ${name}?`}
        message="This action cannot be undone."
        confirmButtonText="Delete"
        loading={deleteStructure.isPending}
        onCancel={close}
        onConfirm={() => deleteStructure.mutate(pending.row.id, outcome('deleted'))}
      />
    );
  })();

  return (
    <Grid fullWidth className="default-grid structure-search-grid">
      <PageTitle title="Structure Search" subtitle="Find a structure and open its record" />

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
            data-testid="structure-search-codes-error"
          />
        </Column>
      )}

      <Column sm={4} md={8} lg={16}>
        <StructureSearchCriteriaForm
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

      {submitted !== null && (
        <Column sm={4} md={8} lg={16}>
          <ResultsNotice
            notice={notice}
            onClose={() => setNotice(null)}
            testId="structure-search-notice"
          />
          {results.isError ? (
            <SearchResultsFrame>
              <SearchEmptyState
                error
                title="Structure search unavailable"
                message="Unable to retrieve structure search results. Try again."
                testId="structure-search-error"
              />
            </SearchResultsFrame>
          ) : (
            <StructureSearchResults
              results={results.data?.content ?? []}
              totalItems={results.data?.totalElements ?? 0}
              loading={results.isPending || results.isPlaceholderData}
              page={page}
              pageSize={pageSize}
              onPageChange={({ page: nextPage, pageSize: nextPageSize }) => {
                setPage(nextPage);
                setPageSize(nextPageSize);
              }}
              sort={sort}
              canAct={canDelete}
              onArchive={(row) => setPending({ action: 'archive', row })}
              onUnarchive={(row) => setPending({ action: 'unarchive', row })}
              onDelete={(row) => setPending({ action: 'delete', row })}
              onSortChange={(next) => {
                setSort(next);
                // Back to page one: page 4 in one order is a different twenty rows in another.
                setPage(1);
              }}
            />
          )}
        </Column>
      )}

      {confirmation}
    </Grid>
  );
};

export default StructureSearchPage;
