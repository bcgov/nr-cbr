import type { MaintainerCriteria } from '../MaintainerFields';
import type { StructureSearchCriteria } from '@/pages/StructureSearch/types';

import { EMPTY_CRITERIA as EMPTY_SEARCH } from '@/pages/StructureSearch/types';

export type { ReportFormat } from '../types';

/**
 * The Structure Detail Report's search criteria (legacy CBR006).
 *
 * <p>Field-for-field from legacy's `structure_detail.jsp`, less the Report Favourites, plus — as
 * the business laid the form out (2026-12-01) — BCTS Business Area, Forest Service Road and
 * Kilometres, which Structure Search already takes. They find structures; the report itself is of
 * one structure, picked from what they find. Every criterion is optional.
 */
export type StructureDetailReportCriteria = MaintainerCriteria & {
  /** Structure #. A contains match, as on Structure Search. */
  structureName: string;
  siteTypeCode: string;
  /** Area: one of the three, by number — the sites whose district rolls up into it. One pick. */
  areaOrgUnit: string;
  /** Forest District. Changing it clears {@link managementOrgUnit}. */
  orgUnit: string;
  managementOrgUnit: string;
  /** BCTS Business Area — a multi-select, as on Structure Search. */
  businessAreaOrgUnit: string[];
  /** A name picked from LRMOPS's road names, matched exactly. */
  forestServiceRoad: string;
  forestFileId: string;
  /** "Br." — the road section, beside Project File ID#. */
  roadSectionId: string;
  /** Kilometres, a range, as on Structure Search. */
  kiloStart: string;
  kiloEnd: string;
};

export const EMPTY_CRITERIA: StructureDetailReportCriteria = {
  structureName: '',
  siteTypeCode: '',
  clientNumber: '',
  clientLocationCode: '',
  maintainerLabel: '',
  areaOrgUnit: '',
  orgUnit: '',
  managementOrgUnit: '',
  businessAreaOrgUnit: [],
  forestServiceRoad: '',
  forestFileId: '',
  roadSectionId: '',
  kiloStart: '',
  kiloEnd: '',
};

/** One value as a multi-select's list: none when blank. */
const asList = (value: string): string[] => (value.trim() === '' ? [] : [value]);

/**
 * The criteria as Structure Search's: legacy's page ran the same structure search, so this one asks
 * the same endpoint, archived structures left out as there. Its district and area stay single
 * choices (they were not on the UAT pick list); Structure Search takes them as lists of one.
 */
export const toStructureSearch = (
  criteria: StructureDetailReportCriteria,
): StructureSearchCriteria => ({
  ...EMPTY_SEARCH,
  ...criteria,
  areaOrgUnit: asList(criteria.areaOrgUnit),
  orgUnit: asList(criteria.orgUnit),
  managementOrgUnit: asList(criteria.managementOrgUnit),
});
