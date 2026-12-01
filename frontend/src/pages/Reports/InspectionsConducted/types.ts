import type { MaintainerCriteria } from '../MaintainerFields';
import type { SortOption } from '../ReportOutput';

export type { ReportFormat } from '../types';

/** Which of the two reports: the Summary (legacy CBR002) or the Detail (legacy CBR001). */
export type InspectionsConductedVariant = 'summary' | 'detail';

/** Where each page keeps its criteria for the tab. */
export const INSPECTIONS_CONDUCTED_STATE_KEYS: Record<InspectionsConductedVariant, string> = {
  summary: 'cbr.report.inspectionsConductedSummary',
  detail: 'cbr.report.inspectionsConductedDetail',
};

/**
 * The Summary's orders, legacy's labels as they were. Legacy sorts Forest Service Road and Project
 * File ID# descending, though their labels do not say so; kept as legacy has it. Forest Service
 * Road is by LRMOPS's road name, which the server sorts on after looking the names up.
 */
export type InspectionsConductedSummarySort =
  'FOREST_SERVICE_ROAD' | 'FOREST_FILE_ID' | 'USER_KM' | 'INSPECTION_DATE';

/**
 * The Detail's orders, legacy's labels. Road Name, User KM is by LRMOPS's road name, which the
 * server sorts on after looking the names up (business, 2026-12-01).
 */
export type InspectionsConductedDetailSort =
  'PROJECT_BRANCH_USER_KM' | 'ROAD_NAME_USER_KM' | 'INSPECTION_DATE';

export type InspectionsConductedSort =
  InspectionsConductedSummarySort | InspectionsConductedDetailSort;

export const SUMMARY_SORT_OPTIONS: readonly SortOption<InspectionsConductedSummarySort>[] = [
  { value: 'FOREST_SERVICE_ROAD', label: 'Forest Service Road' },
  { value: 'FOREST_FILE_ID', label: 'Project File ID#' },
  { value: 'USER_KM', label: 'User Km (Asc)' },
  { value: 'INSPECTION_DATE', label: 'Inspection Date (Desc)' },
];

export const DETAIL_SORT_OPTIONS: readonly SortOption<InspectionsConductedDetailSort>[] = [
  { value: 'PROJECT_BRANCH_USER_KM', label: 'Project Number, Branch, User KM (Asc)' },
  { value: 'ROAD_NAME_USER_KM', label: 'Road Name, User KM (Asc)' },
  { value: 'INSPECTION_DATE', label: 'Inspection Date (Desc)' },
];

/**
 * The Inspections Conducted reports' criteria — legacy's `inspections_conducted.jsp` (Summary) and
 * `inspection_detail.jsp` (Detail).
 *
 * <p>Less three of legacy's: Road Responsibility (commented out of both JSPs), Save/Delete Report
 * Favourite and the Detail's Inspection Type — the Detail lists every type (business, 2026-12-01).
 * Plus Forest Service Road and Kilometres. Every criterion is optional, but the Detail needs an Area or one to eight Forest
 * Districts (business, 2026-11-27).
 */
export type InspectionsConductedCriteria = MaintainerCriteria & {
  /** Structure #. A contains match. */
  structureName: string;
  siteTypeCode: string[];
  inspectionReportStatusCode: string[];
  /** The first and last months of the inspection dates, `yyyy/mm`. */
  inspectionDateStart: string;
  inspectionDateEnd: string;
  /** Area: one of the three, by number — the sites whose district rolls up into it. One pick. */
  areaOrgUnit: string;
  /** Forest District. Changing it clears {@link managementOrgUnit}. */
  orgUnit: string[];
  managementOrgUnit: string[];
  businessAreaOrgUnit: string[];
  /** A name picked from LRMOPS's road names, matched exactly. */
  forestServiceRoad: string;
  forestFileId: string;
  /** "Br." — the road section, beside Project File ID#. */
  roadSectionId: string;
  /** Kilometres, a range — as on the Structure Inventory reports. */
  kiloStart: string;
  kiloEnd: string;
  /** Inspector Name. A contains match. */
  inspectorName: string;
  closeProximity: boolean;
  mostRecentInspections: boolean;
  professionalInspection: boolean;
  sortBy: InspectionsConductedSort;
};

const EMPTY: Omit<InspectionsConductedCriteria, 'sortBy'> = {
  structureName: '',
  siteTypeCode: [],
  inspectionReportStatusCode: [],
  inspectionDateStart: '',
  inspectionDateEnd: '',
  areaOrgUnit: '',
  orgUnit: [],
  managementOrgUnit: [],
  businessAreaOrgUnit: [],
  forestServiceRoad: '',
  forestFileId: '',
  roadSectionId: '',
  kiloStart: '',
  kiloEnd: '',
  clientNumber: '',
  clientLocationCode: '',
  maintainerLabel: '',
  inspectorName: '',
  closeProximity: false,
  mostRecentInspections: false,
  professionalInspection: false,
};

/** Legacy's Summary defaults: nothing set, sorted by Forest Service Road. */
export const EMPTY_SUMMARY_CRITERIA: InspectionsConductedCriteria = {
  ...EMPTY,
  sortBy: 'FOREST_SERVICE_ROAD',
};

/** The Detail's defaults: every inspection type, sorted by project, branch and user km. */
export const EMPTY_DETAIL_CRITERIA: InspectionsConductedCriteria = {
  ...EMPTY,
  sortBy: 'PROJECT_BRANCH_USER_KM',
};
