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
  EMPTY_CRITERIA,
  INSPECTIONS_DUE_STATE_KEYS,
  NO_SPECIAL_EQUIPMENT,
  SORT_OPTIONS,
  type InspectionsDueCriteria,
  type InspectionsDueSort,
  type InspectionsDueVariant,
} from './types';
import { criteriaErrors } from './validation';

import type { SortOption } from '../ReportOutput';
import type { ReportFormat } from '../types';
import type { FC } from 'react';

import {
  useInspectionsDueReferenceDataState,
  useSpecialEquipmentCodes,
  useStructureInspectionStatusCodes,
  useStructureTypeClassCodes,
} from '@/hooks/useConfiguration';
import {
  useInspectionsBlankReport,
  useInspectionsDueDetailedReport,
  useInspectionsDueSummaryReport,
} from '@/hooks/useReports';

/**
 * PDF to print, CSV to work with, KMZ to see on a map — a button each. Legacy offered PDF, Word
 * and Excel; the KMZ is the Structure Inventory – Detailed one, for the structures listed.
 */
const FORMATS = ['CSV', 'KMZ', 'PDF'] as const;

/** The Blank's: its forms are for printing, not for a map. */
const BLANK_FORMATS = ['CSV', 'PDF'] as const;

/** What sets the three reports apart. */
type Variant = {
  id: string;
  title: string;
  subtitle: string;
  stateKey: string;
  /** The Due reports' orders; the Blank's is fixed. */
  sortOptions: readonly SortOption<InspectionsDueSort>[];
  /** The Blank must be run for an Area or one to eight Forest Districts. */
  districtRequired: boolean;
  /** The file's name before the date. */
  filename: string;
  formats: readonly ReportFormat[];
};

const VARIANTS: Record<InspectionsDueVariant, Variant> = {
  summary: {
    id: 'inspections-due-summary',
    title: 'Inspections Due – Summary',
    subtitle: 'One line per structure: filter by when its next inspection is planned.',
    stateKey: INSPECTIONS_DUE_STATE_KEYS.summary,
    sortOptions: SORT_OPTIONS,
    districtRequired: false,
    filename: 'InspectionsDueSummaryReport',
    formats: FORMATS,
  },
  detailed: {
    id: 'inspections-due-detailed',
    title: 'Inspections Due – Detailed',
    subtitle: 'Each structure in detail: filter by when its next inspection is planned.',
    stateKey: INSPECTIONS_DUE_STATE_KEYS.detailed,
    sortOptions: SORT_OPTIONS,
    districtRequired: false,
    filename: 'InspectionsDueDetailedReport',
    formats: FORMATS,
  },
  blank: {
    id: 'inspections-blank',
    title: 'Inspections – Blank Report',
    subtitle: 'A blank inspection form per structure, to fill in on site.',
    stateKey: INSPECTIONS_DUE_STATE_KEYS.blank,
    sortOptions: [],
    districtRequired: true,
    filename: 'InspectionsBlankReport',
    formats: BLANK_FORMATS,
  },
};

/**
 * Inspections Due – Summary (legacy CBR004), – Detailed (legacy CBR003) and Inspections – Blank
 * Report (legacy CBR010): the structures whose next inspection is planned, filtered by when, by
 * the structure and by where it is held.
 *
 * <p>Legacy equivalents: `showInspectionsDueSummaryReport.do`, `showInspectionsDueDetailedReport.do`
 * and `showInspectionsBlankReport.do`, each gated on its `/show…Report`, which every role that can
 * read holds. The Due pages are one form in legacy, and one page here with the Blank, which shares
 * their criteria. Laid out in the reports' four-column grid as the business laid it out
 * (2026-12-01), a row to a group: where the structure is held; its road; who maintains it and
 * what reaching it takes; the structure. No Next Planned Inspection Date, Close Proximity or
 * Structure #. Labels are legacy's; Special Equipment Requirements keeps legacy's "None".
 *
 * <p>The criteria are kept for the browser tab, each report its own; Clear goes back to the
 * defaults. Download PDF and Download CSV fetch the report from the server and save it.
 */
const InspectionsDuePage: FC<{ variant: InspectionsDueVariant }> = ({ variant }) => {
  const config = VARIANTS[variant];
  const { criteria, updateCriteria, reset, resetToken } = useReportCriteria(
    config.stateKey,
    EMPTY_CRITERIA,
  );
  const { codeTables, managementAreasLoading } = useCommonCodeTables(criteria.orgUnit);
  const typeClassCodes = useStructureTypeClassCodes();
  const inspectionStatusCodes = useStructureInspectionStatusCodes();
  const specialEquipmentCodes = useSpecialEquipmentCodes();
  const referenceData = useInspectionsDueReferenceDataState();
  // The Blank must be run for an Area or one to eight Forest Districts (business, 2026-11-27): a
  // province's forms are more than the server can produce before the browser gives up.
  const errors = useMemo(
    () => criteriaErrors(criteria, config.districtRequired),
    [criteria, config.districtRequired],
  );

  // The hooks are called every render; each variant takes its own report.
  const reports = {
    summary: useInspectionsDueSummaryReport(),
    detailed: useInspectionsDueDetailedReport(),
    blank: useInspectionsBlankReport(),
  };
  // Only the criteria the form has: the dates, Structure # or Close Proximity kept for the tab
  // from before the form lost them must not filter the report unseen.
  const sent = useMemo(
    () =>
      Object.fromEntries(
        Object.keys(EMPTY_CRITERIA).map((field) => [
          field,
          criteria[field as keyof InspectionsDueCriteria],
        ]),
      ) as InspectionsDueCriteria,
    [criteria],
  );
  const { run, running } = useReportDownload({
    report: reports[variant],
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
        formats={config.formats}
        codeTablesLoading={referenceData.isLoading}
        onChange={updateCriteria}
        onRun={run}
        running={running}
        onReset={reset}
      >
        {(fields) => (
          <>
            {/* Where the structure is held — on the Blank, an Area or a few districts at a time */}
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

            {/* Who maintains it, and what reaching it takes */}
            <MaintainerFields
              id={config.id}
              className="report-criteria__row-start"
              clientNumber={criteria.clientNumber}
              clientLocationCode={criteria.clientLocationCode}
              maintainerLabel={criteria.maintainerLabel}
              onChange={updateCriteria}
            />
            {fields.codeMultiSelect(
              'specialAccessCode',
              'Special Access Requirements',
              'Any requirement',
              codeTables.specialAccessCodes,
            )}
            {fields.codeSelect(
              'specialEquipmentCode',
              'Special Equipment Requirements',
              'Any requirement',
              specialEquipmentCodes.data ?? [],
              [{ value: NO_SPECIAL_EQUIPMENT, text: 'None' }],
            )}

            {/* The structure */}
            {fields.codeSelect(
              'siteTypeCode',
              'Site Type',
              'Any site type',
              codeTables.siteTypeCodes,
            )}
            {fields.codeMultiSelect(
              'siteStatusCode',
              'Site Status',
              'Any status',
              codeTables.siteStatusCodes,
            )}
            {fields.codeSelect(
              'structureInspectionStatusCode',
              'Inspection Status',
              'Any status',
              inspectionStatusCodes.data ?? [],
            )}
            {fields.codeMultiSelect(
              'structureTypeClassCode',
              'Type/Class',
              'Any type/class',
              typeClassCodes.data ?? [],
            )}
          </>
        )}
      </ReportCriteriaForm>
    </ReportPageLayout>
  );
};

export default InspectionsDuePage;
