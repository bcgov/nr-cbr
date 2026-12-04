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

import { useStructureInventoryDetailedReferenceDataState } from '@/hooks/useConfiguration';
import { useStructureInventoryDetailedReport } from '@/hooks/useReports';

/** Where the page keeps its criteria for the tab. */
export const STRUCTURE_INVENTORY_DETAILED_STATE_KEY = 'cbr.report.structureInventoryDetailed';

const ID = 'structure-inventory-detailed';

/**
 * Structure Inventory – Detailed — a full record per structure (legacy CBR007).
 *
 * <p>Legacy equivalent: `showStructureInventoryDetailedReport.do` →
 * `structure_inventory_detailed.jsp`, gated on `/showStructureInventoryDetailedReport`, which every
 * role that can read holds. Where the Summary is a line per structure, this is a block of labelled
 * fields per structure, and it also comes as a KMZ for a map — the KMZ the inspection reports
 * offer too, for the structures they list.
 *
 * <p>The Summary's form, laid out as it is ({@link StructureInventoryFields}), less Sort By (business,
 * 2026-12-01): the report is always by project, branch and user km.
 *
 * <p>The criteria are kept for the tab, apart from the Summary's; Clear forgets them. Each Download
 * checks the criteria, then fetches the report from the server and saves it: the PDF in legacy's
 * layout, the CSV as legacy's fuller export, the KMZ as a placemark per structure for a map.
 */
const StructureInventoryDetailedPage: FC = () => {
  const { criteria, updateCriteria, reset, resetToken } = useReportCriteria(
    STRUCTURE_INVENTORY_DETAILED_STATE_KEY,
    EMPTY_CRITERIA,
  );
  const { codeTables, managementAreasLoading } = useCommonCodeTables(criteria.orgUnit);
  const referenceData = useStructureInventoryDetailedReferenceDataState();
  const errors = useMemo(() => criteriaErrors(criteria), [criteria]);

  // Downrated Structure? and Sort By are off the form (business, 2026-12-01): a value kept for the
  // tab from before must not filter or order the report unseen. The order is legacy's default.
  const sent = useMemo(
    () => ({ ...criteria, downrated: false, sortBy: EMPTY_CRITERIA.sortBy }),
    [criteria],
  );
  const { run, running } = useReportDownload({
    report: useStructureInventoryDetailedReport(),
    criteria: sent,
    filename: 'StructureInventoryDetailReport',
  });

  return (
    <ReportPageLayout
      id={ID}
      title="Structure Inventory – Detailed"
      subtitle="A full record per structure: filter by where it stands, who maintains it and when it is due for replacement."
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

export default StructureInventoryDetailedPage;
