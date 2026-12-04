import { useMemo } from 'react';

import ReportCriteriaForm from '../ReportCriteriaForm';
import ReportPageLayout from '../ReportPageLayout';
import StructureInventoryFields from '../StructureInventoryFields';
import { useCommonCodeTables } from '../useCommonCodeTables';
import { useReportCriteria } from '../useReportCriteria';
import { useReportDownload } from '../useReportDownload';

import { EMPTY_CRITERIA, FORMATS } from './types';
import { criteriaErrors } from './validation';

import type { FC } from 'react';

import { useStructureInventorySummaryReferenceDataState } from '@/hooks/useConfiguration';
import { useStructureInventorySummaryReport } from '@/hooks/useReports';

/** Where the page keeps its criteria for the tab. */
export const STRUCTURE_INVENTORY_SUMMARY_STATE_KEY = 'cbr.report.structureInventorySummary';

const ID = 'structure-inventory-summary';

/**
 * Structure Inventory – Summary — the first of the Reports (legacy CBR008).
 *
 * <p>Legacy equivalent: `showStructureInventorySummaryReport.do` →
 * `structure_inventory_summary.jsp`, gated on `/showStructureInventorySummaryReport`, which every
 * role that can read holds. One row per structure, filtered by what it is built of, where it
 * stands and who maintains it.
 *
 * <p>Laid out as the business laid it out (2026-12-01), the Detailed's form too
 * ({@link StructureInventoryFields}). No Sort By (business, 2026-12-01): the report is always by
 * project, branch and user km. Labels are legacy's.
 *
 * <p>The criteria are kept for the browser tab, as on the search pages; Clear forgets them.
 * Legacy's Save As / Delete Report Favourite are not carried over for now. Download PDF and
 * Download CSV check the criteria, then fetch the report from the server and save it.
 */
const StructureInventorySummaryPage: FC = () => {
  const { criteria, updateCriteria, reset, resetToken } = useReportCriteria(
    STRUCTURE_INVENTORY_SUMMARY_STATE_KEY,
    EMPTY_CRITERIA,
  );
  const { codeTables, managementAreasLoading } = useCommonCodeTables(criteria.orgUnit);
  const referenceData = useStructureInventorySummaryReferenceDataState();
  const errors = useMemo(() => criteriaErrors(criteria), [criteria]);

  // Downrated Structure? is off the form (2026-12-01): kept for the tab from before, it must not
  // filter the report unseen.
  // Sort By is off it too: the order is legacy's default, whatever was kept from before.
  const sent = useMemo(
    () => ({ ...criteria, downrated: false, sortBy: EMPTY_CRITERIA.sortBy }),
    [criteria],
  );
  const { run, running } = useReportDownload({
    report: useStructureInventorySummaryReport(),
    criteria: sent,
    filename: 'StructureInventorySummaryReport',
  });

  return (
    <ReportPageLayout
      id={ID}
      title="Structure Inventory – Summary"
      subtitle="One line per structure: filter by what it is built of, where it stands and who maintains it."
      codeTablesFailed={referenceData.isError}
    >
      <ReportCriteriaForm
        key={resetToken}
        id={ID}
        criteria={criteria}
        sortOptions={[]}
        errors={errors}
        formats={FORMATS}
        codeTablesLoading={referenceData.isLoading}
        onChange={updateCriteria}
        onRun={run}
        running={running}
        onReset={reset}
      >
        {(fields) => (
          <StructureInventoryFields
            id={ID}
            fields={fields}
            criteria={criteria}
            onChange={updateCriteria}
            codeTables={codeTables}
            loading={referenceData.isLoading || managementAreasLoading}
          />
        )}
      </ReportCriteriaForm>
    </ReportPageLayout>
  );
};

export default StructureInventorySummaryPage;
