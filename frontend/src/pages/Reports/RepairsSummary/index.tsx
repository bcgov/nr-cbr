import { useMemo } from 'react';

import RoadNameCombo from '@/components/core/RoadNameCombo';

import { areaGroup, roadFields } from '../criteriaGroups';
import MaintainerFields from '../MaintainerFields';
import ReportCriteriaForm from '../ReportCriteriaForm';
import ReportPageLayout from '../ReportPageLayout';
import { useCommonCodeTables } from '../useCommonCodeTables';
import { useReportCriteria } from '../useReportCriteria';
import { useReportDownload } from '../useReportDownload';

import { EMPTY_CRITERIA, FORMATS, REPAIR_STATUS_GROUPS, SORT_OPTIONS } from './types';
import { criteriaErrors } from './validation';

import type { FC } from 'react';

import {
  useRepairClassCodes,
  useRepairPriorityCodes,
  useRepairsSummaryReferenceDataState,
  useRepairStatusCodes,
} from '@/hooks/useConfiguration';
import { useRepairsSummaryReport } from '@/hooks/useReports';

/** Where the page keeps its criteria for the tab. */
export const REPAIRS_SUMMARY_STATE_KEY = 'cbr.report.repairsSummary';

const ID = 'repairs-summary';

/**
 * Repairs Summary — the repairs recorded on inspections, by structure (legacy CBR005).
 *
 * <p>Legacy equivalent: `showRepairSummaryReport.do` → `repair_summary.jsp`, gated on
 * `/showRepairSummaryReport`, which every role that can read holds. Laid out in the reports'
 * four-column grid a row to a group, as the business laid it out (2026-12-01): where the structure
 * is held; its road, with Kilometres; who maintains it; the structure and its site; the repairs —
 * status, priority and Structural Safety, the status with legacy's own groups after the codes —
 * and the two switches. Labels and defaults are legacy's: Outstanding repairs, sorted by project and branch.
 *
 * <p>The criteria are kept for the browser tab, as on the other reports; Clear goes back to the
 * defaults. Download PDF and Download CSV fetch the report from the server and save it.
 */
const RepairsSummaryPage: FC = () => {
  const { criteria, updateCriteria, reset, resetToken } = useReportCriteria(
    REPAIRS_SUMMARY_STATE_KEY,
    EMPTY_CRITERIA,
  );
  const { codeTables, managementAreasLoading } = useCommonCodeTables(criteria.orgUnit);
  const repairStatusCodes = useRepairStatusCodes();
  const repairPriorityCodes = useRepairPriorityCodes();
  const repairClassCodes = useRepairClassCodes();
  const referenceData = useRepairsSummaryReferenceDataState();
  const errors = useMemo(() => criteriaErrors(criteria), [criteria]);

  const statusOptions = useMemo(
    () => [...(repairStatusCodes.data ?? []), ...REPAIR_STATUS_GROUPS],
    [repairStatusCodes.data],
  );

  const { run, running } = useReportDownload({
    report: useRepairsSummaryReport(),
    criteria,
    filename: 'RepairsSummaryReport',
  });

  return (
    <ReportPageLayout
      id={ID}
      title="Repairs Summary"
      subtitle="The repairs found on inspections, by structure: filter by their status, priority and safety, and where the structure stands."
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

            {/* The repairs, and the two switches */}
            {fields.codeSelect('repairStatusCode', 'Repair Status', 'Any status', statusOptions)}
            {/* Multi-selects of the codes themselves, in place of legacy's ready-made groups. */}
            {fields.codeMultiSelect(
              'repairPriorityCode',
              'Repair Priority',
              'Any priority',
              repairPriorityCodes.data ?? [],
            )}
            {fields.codeMultiSelect(
              'repairClassCode',
              'Structural Safety',
              'Any structural safety',
              repairClassCodes.data ?? [],
            )}
            <div className="report-criteria__toggles">
              {fields.toggle('downrated', 'Downrated Structure?')}
              {fields.toggle('mostRecentInspections', 'Most Recent Inspections Only?')}
            </div>
          </>
        )}
      </ReportCriteriaForm>
    </ReportPageLayout>
  );
};

export default RepairsSummaryPage;
