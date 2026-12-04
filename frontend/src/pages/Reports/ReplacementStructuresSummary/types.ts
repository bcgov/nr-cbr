import type { MaintainerCriteria } from '../MaintainerFields';

export type { ReportFormat } from '../types';

/**
 * The Replacement Structures Summary report's criteria (legacy CBR009).
 *
 * <p>Field-for-field from legacy's `replacement_structure_summary.jsp`, less Save/Delete Report
 * Favourite, plus the road criteria the other reports offer: Forest Service Road, Project File ID#,
 * Br. and Kilometres. Legacy offers
 * no Sort By — its stored procedure fixes the order — and neither does this. Every criterion is
 * optional.
 */
export type ReplacementStructuresSummaryCriteria = MaintainerCriteria & {
  /** Area: one of the three, by number — the sites whose district rolls up into it. One pick. */
  areaOrgUnit: string;
  /** Forest District. Changing it clears {@link managementOrgUnit}. */
  orgUnit: string[];
  managementOrgUnit: string[];
  siteStatusCode: string[];
  siteTypeCode: string;
  businessAreaOrgUnit: string[];
  /** Forest Service Road: a name picked from LRMOPS's, matched exactly. */
  forestServiceRoad: string;
  forestFileId: string;
  /** "Br." — the road section, beside Project File ID#. */
  roadSectionId: string;
  /** Kilometres, a range — as on the Structure Inventory reports. */
  kiloStart: string;
  kiloEnd: string;
  /** Estimated Load Restriction Date, years `yyyy` — legacy's full log haul traffic date. */
  loadRestrictionYearStart: string;
  loadRestrictionYearEnd: string;
  /** Estimated Replacement Date, years `yyyy` — legacy's light vehicle traffic date. */
  replacementYearStart: string;
  replacementYearEnd: string;
  /** Capital Road: on for capital roads only; off for any road. */
  capitalRoad: boolean;
  /** The order is fixed; kept for the form, unshown. */
  sortBy: 'DEFAULT';
};

/** PDF to print, CSV to work with — a button each. Legacy offered PDF, Word and Excel. */
export const FORMATS = ['CSV', 'PDF'] as const;

/** Legacy's defaults: nothing set. */
export const EMPTY_CRITERIA: ReplacementStructuresSummaryCriteria = {
  areaOrgUnit: '',
  orgUnit: [],
  managementOrgUnit: [],
  siteStatusCode: [],
  siteTypeCode: '',
  businessAreaOrgUnit: [],
  forestServiceRoad: '',
  forestFileId: '',
  roadSectionId: '',
  kiloStart: '',
  kiloEnd: '',
  loadRestrictionYearStart: '',
  loadRestrictionYearEnd: '',
  replacementYearStart: '',
  replacementYearEnd: '',
  capitalRoad: false,
  clientNumber: '',
  clientLocationCode: '',
  maintainerLabel: '',
  sortBy: 'DEFAULT',
};
