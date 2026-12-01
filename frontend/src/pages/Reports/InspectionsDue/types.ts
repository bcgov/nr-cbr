import type { MaintainerCriteria } from '../MaintainerFields';
import type { SortOption } from '../ReportOutput';

export type { ReportFormat } from '../types';

/**
 * Which of the three reports: Inspections Due – Summary (legacy CBR004), – Detailed (legacy
 * CBR003), or Inspections – Blank Report (legacy CBR010).
 */
export type InspectionsDueVariant = 'summary' | 'detailed' | 'blank';

/** Where each page keeps its criteria for the tab. */
export const INSPECTIONS_DUE_STATE_KEYS: Record<InspectionsDueVariant, string> = {
  summary: 'cbr.report.inspectionsDueSummary',
  detailed: 'cbr.report.inspectionsDueDetailed',
  blank: 'cbr.report.inspectionsBlank',
};

/**
 * The Inspections Due reports' order, legacy's labels — within the forest district (and, on the
 * Detailed, the management area), then by branch and kilometre, as legacy sorts them. Forest
 * Service Road is by LRMOPS's road name, which the server sorts on after looking the names up.
 */
export type InspectionsDueSort = 'FOREST_SERVICE_ROAD' | 'FOREST_FILE_ID';

/** The Due reports' orders, Forest Service Road the default — legacy's. */
export const SORT_OPTIONS: readonly SortOption<InspectionsDueSort>[] = [
  { value: 'FOREST_SERVICE_ROAD', label: 'Forest Service Road' },
  { value: 'FOREST_FILE_ID', label: 'Project File ID#' },
];

/** Special Equipment Requirements' extra choice: structures that need none. Legacy's "None". */
export const NO_SPECIAL_EQUIPMENT = 'NONE';

/**
 * The criteria of the three reports — legacy's `inspections_due_summary.jsp`,
 * `inspections_due_detailed.jsp` (the same form) and `inspections_blank.jsp`.
 *
 * <p>Less Save/Delete Report Favourite, legacy's, and — as the business laid the forms out
 * (2026-12-01) — less Next Planned Inspection Date, No Next Planned Inspection Date, Close
 * Proximity and the Blank's Structure #, which the server still accepts. Plus Forest Service Road
 * and Kilometres. Every criterion is optional, but the Blank needs an Area or one to eight Forest
 * Districts (business, 2026-11-27).
 */
export type InspectionsDueCriteria = MaintainerCriteria & {
  siteTypeCode: string;
  /** Type/Class. */
  structureTypeClassCode: string[];
  /** Inspection Status — the structure's. */
  structureInspectionStatusCode: string;
  siteStatusCode: string[];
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
  specialAccessCode: string[];
  /** A code, {@link NO_SPECIAL_EQUIPMENT} for none, or blank for any. */
  specialEquipmentCode: string;
  /** The Blank's order is fixed; it keeps the default, unshown. */
  sortBy: InspectionsDueSort;
};

/** The defaults, for all three: nothing set, sorted by Forest Service Road. */
export const EMPTY_CRITERIA: InspectionsDueCriteria = {
  siteTypeCode: '',
  structureTypeClassCode: [],
  structureInspectionStatusCode: '',
  siteStatusCode: [],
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
  specialAccessCode: [],
  specialEquipmentCode: '',
  sortBy: 'FOREST_SERVICE_ROAD',
};
