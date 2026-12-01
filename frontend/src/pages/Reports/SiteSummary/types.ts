import type { MaintainerCriteria } from '../MaintainerFields';

export type { ReportFormat } from '../types';

/**
 * The Site – Summary report's criteria: Site Search's, as the business picked them (2026-12-01) —
 * less Site #, Crossing Name and Kilometres — plus the reports' Area. The maintainer is picked, as
 * on the other reports; a name typed without a pick filters nothing. Every criterion is optional.
 */
export type SiteSummaryCriteria = MaintainerCriteria & {
  /** Status — the site's. */
  siteStatusCode: string[];
  forestFileId: string;
  /** "Br." — the road section, beside Project File ID#. */
  roadSectionId: string;
  structureInspectionStatusCode: string;
  /** A name picked from LRMOPS's road names, matched exactly. */
  forestServiceRoad: string;
  /** Area: one of the three, by number — the sites whose district rolls up into it. One pick. */
  areaOrgUnit: string;
  /** Forest District. Changing it clears {@link managementOrgUnit}. */
  orgUnit: string[];
  managementOrgUnit: string[];
  businessAreaOrgUnit: string[];
  specialAccessCode: string[];
  siteTypeCode: string;
  /** Incomplete Data? — Site Search's rule. */
  incomplete: boolean;
  capitalRoad: boolean;
  /** One order, Site Search's, so the form offers no Sort By. */
  sortBy: 'DEFAULT';
};

/** CSV to work with, KMZ to see on a map — a button each. No PDF (business, 2026-12-01). */
export const FORMATS = ['CSV', 'KMZ'] as const;

export const EMPTY_CRITERIA: SiteSummaryCriteria = {
  siteStatusCode: [],
  forestFileId: '',
  roadSectionId: '',
  structureInspectionStatusCode: '',
  forestServiceRoad: '',
  clientNumber: '',
  clientLocationCode: '',
  maintainerLabel: '',
  areaOrgUnit: '',
  orgUnit: [],
  managementOrgUnit: [],
  businessAreaOrgUnit: [],
  specialAccessCode: [],
  siteTypeCode: '',
  incomplete: false,
  capitalRoad: false,
  sortBy: 'DEFAULT',
};
