import { EMPTY_CRITERIA as EMPTY_SUMMARY_CRITERIA } from '../StructureInventorySummary/types';

import type { StructureInventorySummaryCriteria } from '../StructureInventorySummary/types';
import type { ReportFormat } from '../types';

export type { ReportFormat, StructureInventorySort } from '../types';

/**
 * The Structure Inventory – Detailed report's criteria (legacy CBR007).
 *
 * <p>Legacy's `structure_inventory_detailed.jsp`, less the Report Favourites, plus — as the
 * business laid the form out (2026-12-01) — the Summary's construction filters, Forest Service
 * Road, Incomplete Data? and Estimated Closure: the Summary's criteria, field for field. Every
 * criterion is optional: legacy runs the report with none set.
 */
export type StructureInventoryDetailedCriteria = StructureInventorySummaryCriteria;

/** As legacy: PDF to print, CSV to work with, KMZ to see on a map. */
export const FORMATS: readonly ReportFormat[] = ['CSV', 'KMZ', 'PDF'];

/** Legacy's defaults: nothing set, sorted by project, branch and user km. */
export const EMPTY_CRITERIA: StructureInventoryDetailedCriteria = EMPTY_SUMMARY_CRITERIA;
