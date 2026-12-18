import { Search as SearchIcon } from '@carbon/icons-react';
import { Button, InlineNotification } from '@carbon/react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import RoadNameCombo from '@/components/core/RoadNameCombo';

import { criteriaFields } from '../criteriaFields';
import { districtsInArea, roadFields } from '../criteriaGroups';
import MaintainerFields from '../MaintainerFields';
import { reportFilename } from '../reportFilename';
import ReportPageLayout from '../ReportPageLayout';
import { useReportCriteria } from '../useReportCriteria';
import { checkFields, isKilometre, KILOMETRES_MESSAGE } from '../validation';

import StructureDetailResults from './StructureDetailResults';
import {
  EMPTY_CRITERIA,
  toStructureSearch,
  type ReportFormat,
  type StructureDetailReportCriteria,
} from './types';

import type { StructureSearchCriteria, StructureSearchResult } from '@/pages/StructureSearch/types';
import type { FC, SubmitEventHandler } from 'react';

import { orgUnitOptions, withIsNull } from '@/components/core/MultiCodeSelect/options';
import { PickFieldsContext } from '@/components/core/PickFields/context';
import { usePickFields } from '@/components/core/PickFields/usePickFields';
import { useNotification } from '@/context/notification/useNotification';
import {
  useAreas,
  useBusinessAreas,
  useForestDistricts,
  useManagementAreas,
  useSiteTypeCodes,
  useStructureDetailReportReferenceDataState,
} from '@/hooks/useConfiguration';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { useStructureDetailReport } from '@/hooks/useReports';
import { useStructureSearch } from '@/hooks/useStructureSearch';
import { apiErrorMessage } from '@/utils/apiError';
import { saveFile } from '@/utils/saveFile';
import { readSessionState, writeSessionState } from '@/utils/sessionState';

/** Where the page keeps its criteria for the tab. */
export const STRUCTURE_DETAIL_REPORT_STATE_KEY = 'cbr.report.structureDetail';

/** Where it keeps the search that was run, and the page of its results being shown. */
const SEARCH_STATE_KEY = `${STRUCTURE_DETAIL_REPORT_STATE_KEY}.search`;

const ID = 'structure-detail-report';

type SavedSearch = {
  submitted: StructureSearchCriteria | null;
  page: number;
  pageSize: number;
};

/**
 * Structure Detail Report — the full record of one structure (legacy CBR006).
 *
 * <p>Legacy equivalent: `showStructureDetailReport.do` → `structure_detail.jsp`, gated on
 * `/showStructureDetailReport`, which every role that can read holds. Unlike the Inventory reports
 * it is of one structure: legacy's criteria find structures — through the same structure search
 * Structure Search runs, archived ones left out — and each one found has a Download button per
 * format for its report. Laid out in the reports' four-column grid a row to a group, as the
 * business laid it out (2026-12-01): where the structure is held; its road; who maintains it; the
 * structure.
 *
 * <p>The criteria and the search are kept for the browser tab, as on the search pages; Clear
 * forgets both. A row's PDF or CSV downloads as `StructureDetailReport_<Structure #>_<date>`.
 */
const StructureDetailReportPage: FC = () => {
  const { criteria, updateCriteria, reset, resetToken } = useReportCriteria(
    STRUCTURE_DETAIL_REPORT_STATE_KEY,
    EMPTY_CRITERIA,
  );
  const [search, setSearch] = useState<SavedSearch>(() => ({
    submitted: null,
    page: 1,
    pageSize: 20,
    ...readSessionState<Partial<SavedSearch>>(SEARCH_STATE_KEY),
  }));
  const { display } = useNotification();

  useEffect(() => {
    writeSessionState(SEARCH_STATE_KEY, search);
  }, [search]);

  const siteTypeCodes = useSiteTypeCodes();
  const areas = useAreas();
  const forestDistricts = useForestDistricts();
  const businessAreas = useBusinessAreas();
  const managementAreas = useManagementAreas(criteria.orgUnit);
  const referenceData = useStructureDetailReportReferenceDataState();

  // Carbon's Pagination is one-based; the backend is zero-based.
  const results = useStructureSearch(search.submitted, search.page - 1, search.pageSize);

  // Kilometres a number, as on Structure Search: shown once the box is left, and all on Search.
  const errors = useMemo(() => {
    const found: Partial<Record<keyof StructureDetailReportCriteria, string>> = {};
    checkFields(criteria, ['kiloStart', 'kiloEnd'], isKilometre, KILOMETRES_MESSAGE, found);
    return found;
  }, [criteria]);
  const {
    shown,
    leave,
    submit: check,
  } = useFieldErrors<keyof StructureDetailReportCriteria>(errors);

  const fields = criteriaFields<StructureDetailReportCriteria>({
    id: ID,
    criteria,
    shown,
    leave,
    onChange: updateCriteria,
    codeTablesLoading: referenceData.isLoading,
  });
  const { text, codeSelect, orgUnitSelect, areaSelect, multiSelect, range } = fields;

  const picks = usePickFields();

  const submit: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    // Both run, so every message shows at once — a road or maintainer typed and not picked too.
    const valid = check();
    const picked = picks.check();
    if (!valid || !picked) {
      return;
    }
    setSearch((current) => ({ ...current, submitted: toStructureSearch(criteria), page: 1 }));
  };

  const resetPicks = picks.reset;
  const clear = useCallback(() => {
    resetPicks();
    reset();
    setSearch((current) => ({ ...current, submitted: null, page: 1 }));
  }, [reset, resetPicks]);

  const report = useStructureDetailReport();
  const running = report.isPending ? report.variables : null;

  const run = useCallback(
    (structure: StructureSearchResult, format: ReportFormat) => {
      report.mutate(
        { structureId: structure.id, format },
        {
          onSuccess: (file) =>
            saveFile(
              file,
              reportFilename(
                `StructureDetailReport_${structure.structureName || structure.id}`,
                format,
              ),
            ),
          onError: (error) => {
            display({
              kind: 'error',
              title: `The ${format} could not be produced`,
              subtitle: apiErrorMessage(error, 'Try again. Contact support if this continues.'),
              timeout: 0,
            });
          },
        },
      );
    },
    [report, display],
  );

  return (
    <ReportPageLayout
      id={ID}
      title="Structure Detail Report"
      subtitle="The full record of one structure: find it, then download its report."
      codeTablesFailed={referenceData.isError}
    >
      <PickFieldsContext.Provider value={picks.value}>
        <form
          key={resetToken}
          onSubmit={submit}
          data-testid={`${ID}-form`}
          className="report-criteria__form"
        >
          <div className="report-criteria__grid">
            {/* Where the structure is held */}
            {areaSelect(areas.data ?? [])}
            {orgUnitSelect(
              'orgUnit',
              'Forest District',
              'Any district',
              districtsInArea(forestDistricts.data ?? [], areas.data ?? [], criteria.areaOrgUnit),
            )}
            {orgUnitSelect(
              'managementOrgUnit',
              'Management Area',
              criteria.orgUnit === '' ? 'Select a forest district first' : 'Any management area',
              managementAreas.data ?? [],
              referenceData.isLoading || managementAreas.isFetching,
            )}
            {multiSelect(
              'businessAreaOrgUnit',
              'BCTS Business Area',
              'Any business area',
              withIsNull(orgUnitOptions(businessAreas.data ?? [])),
              { filterable: true },
            )}

            {/* Its road — a pick list of LRMOPS's names, matched exactly, as on the other reports */}
            <div className="report-criteria__row-start">
              <RoadNameCombo
                id={`${ID}-forestServiceRoad`}
                value={criteria.forestServiceRoad}
                onChange={(roadName) => updateCriteria('forestServiceRoad', roadName)}
              />
            </div>
            {roadFields(fields)}
            {range('kiloStart', 'kiloEnd', 'Kilometres', 'kilometres')}

            {/* Who maintains it */}
            <MaintainerFields
              id={ID}
              className="report-criteria__row-start"
              clientNumber={criteria.clientNumber}
              clientLocationCode={criteria.clientLocationCode}
              maintainerLabel={criteria.maintainerLabel}
              onChange={updateCriteria}
            />

            {/* The structure */}
            <div className="report-criteria__row-start">
              {text('structureName', 'Structure #', 14)}
            </div>
            {codeSelect('siteTypeCode', 'Site Type', 'Any site type', siteTypeCodes.data ?? [])}
          </div>
          <div className="report-criteria__actions">
            <Button kind="ghost" type="button" onClick={clear} data-testid={`${ID}-reset`}>
              Clear
            </Button>
            <Button type="submit" renderIcon={SearchIcon} data-testid={`${ID}-search`}>
              Search
            </Button>
          </div>
        </form>
      </PickFieldsContext.Provider>

      {search.submitted !== null && (
        <div className="report-criteria__results-column">
          {results.isError ? (
            <InlineNotification
              kind="error"
              lowContrast
              hideCloseButton
              title="The search could not be run"
              subtitle="Try again, or narrow the criteria."
              data-testid={`${ID}-error`}
            />
          ) : (
            <StructureDetailResults
              results={results.data?.content ?? []}
              totalItems={results.data?.totalElements ?? 0}
              loading={results.isPending || results.isPlaceholderData}
              page={search.page}
              pageSize={search.pageSize}
              onPageChange={({ page, pageSize }) =>
                setSearch((current) => ({ ...current, page, pageSize }))
              }
              onRun={run}
              running={running}
            />
          )}
        </div>
      )}
    </ReportPageLayout>
  );
};

export default StructureDetailReportPage;
