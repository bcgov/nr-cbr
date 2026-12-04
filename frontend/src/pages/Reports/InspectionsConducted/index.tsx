import { useMemo } from 'react';

import RoadNameCombo from '@/components/core/RoadNameCombo';

import { areaGroup, roadFields } from '../criteriaGroups';
import MaintainerFields from '../MaintainerFields';
import ReportCriteriaForm from '../ReportCriteriaForm';
import ReportPageLayout from '../ReportPageLayout';
import { useCommonCodeTables } from '../useCommonCodeTables';
import { useReportCriteria } from '../useReportCriteria';
import { useReportDownload } from '../useReportDownload';

import {
  DETAIL_SORT_OPTIONS,
  EMPTY_DETAIL_CRITERIA,
  EMPTY_SUMMARY_CRITERIA,
  INSPECTIONS_CONDUCTED_STATE_KEYS,
  SUMMARY_SORT_OPTIONS,
  type InspectionsConductedCriteria,
  type InspectionsConductedSort,
  type InspectionsConductedVariant,
} from './types';
import { criteriaErrors } from './validation';

import type { SortOption } from '../ReportOutput';
import type { FC } from 'react';

import {
  useInspectionReportStatusCodes,
  useInspectionsConductedReferenceDataState,
} from '@/hooks/useConfiguration';
import {
  useInspectionsConductedDetailReport,
  useInspectionsConductedSummaryReport,
} from '@/hooks/useReports';

/**
 * PDF to print, CSV to work with, KMZ to see on a map — a button each. Legacy offered PDF, Word
 * and Excel; the KMZ is the Structure Inventory – Detailed one, for the structures listed.
 */
const FORMATS = ['CSV', 'KMZ', 'PDF'] as const;

/** What sets the two reports apart. */
type Variant = {
  id: string;
  title: string;
  subtitle: string;
  stateKey: string;
  empty: InspectionsConductedCriteria;
  sortOptions: readonly SortOption<InspectionsConductedSort>[];
  /** The file's name before the date. */
  filename: string;
  /**
   * An Area or one to eight Forest Districts required — the Detail, which a province's run is too
   * large to produce (business, 2026-11-27).
   */
  districtRequired: boolean;
};

const VARIANTS: Record<InspectionsConductedVariant, Variant> = {
  summary: {
    id: 'inspections-conducted-summary',
    title: 'Inspections Conducted – Summary',
    subtitle: 'One line per inspection: filter by when it was done, its status and who did it.',
    stateKey: INSPECTIONS_CONDUCTED_STATE_KEYS.summary,
    empty: EMPTY_SUMMARY_CRITERIA,
    sortOptions: SUMMARY_SORT_OPTIONS,
    filename: 'InspectionsConductedSummaryReport',
    districtRequired: false,
  },
  detail: {
    id: 'inspections-conducted-detail',
    title: 'Inspections Conducted – Detail',
    subtitle:
      'Each inspection in full: filter by its type, when it was done, its status and who did it.',
    stateKey: INSPECTIONS_CONDUCTED_STATE_KEYS.detail,
    empty: EMPTY_DETAIL_CRITERIA,
    sortOptions: DETAIL_SORT_OPTIONS,
    filename: 'InspectionsConductedDetailReport',
    districtRequired: true,
  },
};

/**
 * Inspections Conducted – Summary (legacy CBR002) and – Detail (legacy CBR001): the inspections
 * done, filtered by when, by status and by who did them.
 *
 * <p>Legacy equivalents: `showInspectionsConductedReport.do` → `inspections_conducted.jsp` and
 * `showInspectionReport.do` → `inspection_detail.jsp`, each gated on its `/show…Report`, which
 * every role that can read holds. The two pages ask the same, so they are one form here, laid out
 * in the reports' four-column grid a row to a group, as the business laid it out (2026-12-01):
 * where the structure is held; its road, with Forest Service Road and Kilometres; who maintains
 * it; the structure and the inspection; who inspected, and the switches. Labels are legacy's;
 * Inspection Date is a month range, as on Inspection Search.
 *
 * <p>The criteria are kept for the browser tab, each report its own; Clear goes back to the
 * defaults. Download PDF and Download CSV fetch the report from the server and save it.
 */
const InspectionsConductedPage: FC<{ variant: InspectionsConductedVariant }> = ({ variant }) => {
  const config = VARIANTS[variant];
  const { criteria, updateCriteria, reset, resetToken } = useReportCriteria(
    config.stateKey,
    config.empty,
  );
  const { codeTables, managementAreasLoading } = useCommonCodeTables(criteria.orgUnit);
  const reportStatusCodes = useInspectionReportStatusCodes();
  const referenceData = useInspectionsConductedReferenceDataState();
  const errors = useMemo(
    () => criteriaErrors(criteria, config.districtRequired),
    [criteria, config.districtRequired],
  );

  // Both mutations, as hooks are called every render; the page's variant picks its own.
  const summaryReport = useInspectionsConductedSummaryReport();
  const detailReport = useInspectionsConductedDetailReport();
  // Only the criteria the form has: an Inspection Type kept for the tab from before the Detail lost
  // it must not filter the report unseen.
  const sent = useMemo(
    () =>
      Object.fromEntries(
        Object.keys(config.empty).map((field) => [
          field,
          criteria[field as keyof InspectionsConductedCriteria],
        ]),
      ) as InspectionsConductedCriteria,
    [criteria, config.empty],
  );
  const { run, running } = useReportDownload({
    report: variant === 'summary' ? summaryReport : detailReport,
    criteria: sent,
    filename: config.filename,
  });

  return (
    <ReportPageLayout
      id={config.id}
      title={config.title}
      subtitle={config.subtitle}
      codeTablesFailed={referenceData.isError}
    >
      <ReportCriteriaForm
        key={`${variant}-${resetToken}`}
        id={config.id}
        criteria={criteria}
        sortOptions={config.sortOptions}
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
            {/* Where the structure is held — on the Detail, an Area or a few districts at a time */}
            {areaGroup(fields, codeTables, {
              criteria,
              loading: referenceData.isLoading || managementAreasLoading,
              districtRequired: config.districtRequired,
            })}

            {/* Its road — a pick list of LRMOPS's names, matched exactly, as on the other reports */}
            <div className="report-criteria__row-start">
              <RoadNameCombo
                id={`${config.id}-forestServiceRoad`}
                value={criteria.forestServiceRoad}
                onChange={(roadName) => updateCriteria('forestServiceRoad', roadName)}
              />
            </div>
            {roadFields(fields)}
            {fields.range('kiloStart', 'kiloEnd', 'Kilometres', 'kilometres')}

            {/* Who maintains it */}
            <MaintainerFields
              id={config.id}
              className="report-criteria__row-start"
              clientNumber={criteria.clientNumber}
              clientLocationCode={criteria.clientLocationCode}
              maintainerLabel={criteria.maintainerLabel}
              onChange={updateCriteria}
            />

            {/* The structure and the inspection */}
            <div className="report-criteria__row-start">
              {fields.text('structureName', 'Structure #', 14)}
            </div>
            {fields.codeMultiSelect(
              'siteTypeCode',
              'Site Type',
              'Any site type',
              codeTables.siteTypeCodes,
            )}
            {fields.codeMultiSelect(
              'inspectionReportStatusCode',
              'Inspection Report Status',
              'Any status',
              reportStatusCodes.data ?? [],
            )}
            {fields.monthRange('inspectionDateStart', 'inspectionDateEnd', 'Inspection Date')}

            {/* Who inspected, and the switches */}
            {fields.text('inspectorName', 'Inspector Name', 255)}
            {fields.toggle('closeProximity', 'Close Proximity Inspection Required?')}
            {fields.toggle('mostRecentInspections', 'Most Recent Inspections Only?')}
            {fields.toggle('professionalInspection', 'Detailed Inspection Recommended?')}
          </>
        )}
      </ReportCriteriaForm>
    </ReportPageLayout>
  );
};

export default InspectionsConductedPage;
