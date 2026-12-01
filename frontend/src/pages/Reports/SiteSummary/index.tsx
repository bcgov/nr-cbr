import RoadNameCombo from '@/components/core/RoadNameCombo';

import { areaGroup, roadFields } from '../criteriaGroups';
import MaintainerFields from '../MaintainerFields';
import ReportCriteriaForm from '../ReportCriteriaForm';
import ReportPageLayout from '../ReportPageLayout';
import { useCommonCodeTables } from '../useCommonCodeTables';
import { useReportCriteria } from '../useReportCriteria';
import { useReportDownload } from '../useReportDownload';

import { EMPTY_CRITERIA, FORMATS } from './types';

import type { FC } from 'react';

import {
  useSiteSummaryReferenceDataState,
  useStructureInspectionStatusCodes,
} from '@/hooks/useConfiguration';
import { useSiteSummaryReport } from '@/hooks/useReports';

/** Where the page keeps its criteria for the tab. */
export const SITE_SUMMARY_STATE_KEY = 'cbr.report.siteSummary';

const ID = 'site-summary';

/** Nothing to check: every criterion is a pick, or text matched as typed. */
const NO_ERRORS = {};

/**
 * Site – Summary — the sites Site Search would find, as a CSV of Site Search's columns with each
 * site's coordinates, or a KMZ of a placemark per site. New in CBR (business, 2026-12-01), first
 * of the reports; every role that can read may run it.
 *
 * <p>Site Search's criteria, as the business picked them, where Site Search has them: status, file
 * and inspection status; road and maintainer; where the site is held, Area first; access, type and
 * the two switches.
 * The criteria are kept for the browser tab, as on the other reports; Clear forgets them.
 */
const SiteSummaryPage: FC = () => {
  const { criteria, updateCriteria, reset, resetToken } = useReportCriteria(
    SITE_SUMMARY_STATE_KEY,
    EMPTY_CRITERIA,
  );
  const { codeTables, managementAreasLoading } = useCommonCodeTables(criteria.orgUnit);
  const inspectionStatusCodes = useStructureInspectionStatusCodes();
  const referenceData = useSiteSummaryReferenceDataState();

  const { run, running } = useReportDownload({
    report: useSiteSummaryReport(),
    criteria,
    filename: 'SiteSummaryReport',
  });

  return (
    <ReportPageLayout
      id={ID}
      title="Site – Summary"
      subtitle="The crossing sites, a line each: filter by where they are, their road, maintainer or status."
      codeTablesFailed={referenceData.isError}
    >
      <ReportCriteriaForm
        key={resetToken}
        id={ID}
        criteria={criteria}
        sortOptions={[]}
        errors={NO_ERRORS}
        formats={FORMATS}
        codeTablesLoading={referenceData.isLoading}
        onChange={updateCriteria}
        onRun={run}
        running={running}
        onReset={reset}
      >
        {(fields) => (
          <>
            {/* Laid out as Site Search (business, 2026-12-01), less Site #, Crossing Name and
                Kilometres, with the reports' Area at the head of the districts' row. */}
            {/* The site's status, its road's file and branch, its inspections' */}
            {fields.codeMultiSelect(
              'siteStatusCode',
              'Status',
              'Any status',
              codeTables.siteStatusCodes,
            )}
            {roadFields(fields)}
            {fields.codeSelect(
              'structureInspectionStatusCode',
              'Inspection Status',
              'Any inspection status',
              inspectionStatusCodes.data ?? [],
            )}

            {/* Its road — a pick list of LRMOPS's names, matched exactly — and who maintains it */}
            <div className="report-criteria__row-start">
              <RoadNameCombo
                id={`${ID}-forestServiceRoad`}
                value={criteria.forestServiceRoad}
                onChange={(roadName) => updateCriteria('forestServiceRoad', roadName)}
              />
            </div>
            <MaintainerFields
              id={ID}
              clientNumber={criteria.clientNumber}
              clientLocationCode={criteria.clientLocationCode}
              maintainerLabel={criteria.maintainerLabel}
              onChange={updateCriteria}
            />

            {/* Where the site is held */}
            {areaGroup(fields, codeTables, {
              criteria,
              loading: referenceData.isLoading || managementAreasLoading,
              rowStart: true,
            })}

            {/* What reaching it takes, what it is, and the two switches */}
            <div className="report-criteria__row-start">
              {fields.codeMultiSelect(
                'specialAccessCode',
                'Special Access Requirements',
                'Any requirement',
                codeTables.specialAccessCodes,
              )}
            </div>
            {fields.codeSelect(
              'siteTypeCode',
              'Site Type',
              'Any site type',
              codeTables.siteTypeCodes,
            )}
            <div className="report-criteria__toggles">
              {fields.toggle('incomplete', 'Incomplete Data?')}
              {fields.toggle('capitalRoad', 'Capital Road')}
            </div>
          </>
        )}
      </ReportCriteriaForm>
    </ReportPageLayout>
  );
};

export default SiteSummaryPage;
