import { useMemo } from 'react';

import RoadNameCombo from '@/components/core/RoadNameCombo';

import { areaGroup, roadFields } from '../criteriaGroups';
import MaintainerFields from '../MaintainerFields';
import ReportCriteriaForm from '../ReportCriteriaForm';
import ReportPageLayout from '../ReportPageLayout';
import { useCommonCodeTables } from '../useCommonCodeTables';
import { useReportCriteria } from '../useReportCriteria';
import { useReportDownload } from '../useReportDownload';

import { EMPTY_CRITERIA, FORMATS, SORT_OPTIONS } from './types';
import { criteriaErrors } from './validation';

import type { FC } from 'react';

import {
  useMonitoringStatusCodes,
  useMonitorsSummaryReferenceDataState,
} from '@/hooks/useConfiguration';
import { useMonitorsSummaryReport } from '@/hooks/useReports';

/** Where the page keeps its criteria for the tab. */
export const MONITORS_SUMMARY_STATE_KEY = 'cbr.report.monitorsSummary';

const ID = 'monitors-summary';

/**
 * Monitors Summary — the monitoring items recorded on inspections, by structure (legacy CBR011).
 *
 * <p>Legacy equivalent: `showMonitorSummaryReport.do` → `monitor_summary.jsp`, gated on
 * `/showMonitorSummaryReport`, which every role that can read holds. Laid out in the reports'
 * four-column grid a row to a group, as the business laid it out (2026-12-01): where the structure
 * is held; its road; who maintains it; the structure and its site; the items' status and Most
 * Recent Inspections Only. Labels are legacy's.
 *
 * <p>The criteria are kept for the browser tab, as on the other reports; Clear forgets them.
 * Download PDF and Download CSV fetch the report from the server and save it.
 */
const MonitorsSummaryPage: FC = () => {
  const { criteria, updateCriteria, reset, resetToken } = useReportCriteria(
    MONITORS_SUMMARY_STATE_KEY,
    EMPTY_CRITERIA,
  );
  const { codeTables, managementAreasLoading } = useCommonCodeTables(criteria.orgUnit);
  const monitoringStatusCodes = useMonitoringStatusCodes();
  const referenceData = useMonitorsSummaryReferenceDataState();
  const errors = useMemo(() => criteriaErrors(criteria), [criteria]);

  const { run, running } = useReportDownload({
    report: useMonitorsSummaryReport(),
    criteria,
    filename: 'MonitorsSummaryReport',
  });

  return (
    <ReportPageLayout
      id={ID}
      title="Monitors Summary"
      subtitle="The monitoring items found on inspections, by structure: filter by their status, and where the structure stands."
      codeTablesFailed={referenceData.isError}
    >
      <ReportCriteriaForm
        key={resetToken}
        id={ID}
        criteria={criteria}
        sortOptions={SORT_OPTIONS}
        errors={errors}
        formats={FORMATS}
        codeTablesLoading={referenceData.isLoading}
        onChange={updateCriteria}
        onRun={run}
        running={running}
        onReset={reset}
      >
        {(fields) => (
          <>
            {/* Where the structure is held */}
            {areaGroup(fields, codeTables, {
              criteria,
              loading: referenceData.isLoading || managementAreasLoading,
            })}

            {/* Its road — a pick list of LRMOPS's names, matched exactly, as on the other reports */}
            <div className="report-criteria__row-start">
              <RoadNameCombo
                id={`${ID}-forestServiceRoad`}
                value={criteria.forestServiceRoad}
                onChange={(roadName) => updateCriteria('forestServiceRoad', roadName)}
              />
            </div>
            {roadFields(fields)}
            {fields.range('kiloStart', 'kiloEnd', 'Kilometres', 'kilometres')}

            {/* Who maintains it */}
            <MaintainerFields
              id={ID}
              className="report-criteria__row-start"
              clientNumber={criteria.clientNumber}
              clientLocationCode={criteria.clientLocationCode}
              maintainerLabel={criteria.maintainerLabel}
              onChange={updateCriteria}
            />

            {/* The structure and its site */}
            <div className="report-criteria__row-start">
              {fields.text('structureName', 'Structure #', 14)}
            </div>
            {fields.text('siteId', 'Site #', 10)}
            {fields.codeMultiSelect(
              'siteStatusCode',
              'Site Status',
              'Any status',
              codeTables.siteStatusCodes,
            )}
            {fields.codeSelect(
              'siteTypeCode',
              'Site Type',
              'Any site type',
              codeTables.siteTypeCodes,
            )}

            {/* The items' status, and the switch */}
            {fields.codeMultiSelect(
              'monitoringStatusCode',
              'Monitoring Status',
              'Any status',
              monitoringStatusCodes.data ?? [],
            )}
            {fields.toggle('mostRecentInspections', 'Most Recent Inspections Only?')}
          </>
        )}
      </ReportCriteriaForm>
    </ReportPageLayout>
  );
};

export default MonitorsSummaryPage;
