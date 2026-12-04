import {
  EMPTY_COMMON_CRITERIA,
  type ReportFormat,
  type StructureInventoryCommonCriteria,
} from '../types';

export type { ReportFormat, StructureInventorySort } from '../types';

/**
 * The Structure Inventory – Summary report's criteria (legacy CBR008).
 *
 * <p>Legacy's `structure_inventory_summary.jsp`, less Save/Delete Report Favourite, left out for
 * now, plus — as the business laid the forms out (2026-12-01) — Forest Service Road, Incomplete
 * Data? and Estimated Closure. The Detailed has the same criteria. Downrated Structure? stays in
 * the shared criteria but is off both forms.
 * Every criterion is optional — legacy runs the report with none set.
 */
export type StructureInventorySummaryCriteria = StructureInventoryCommonCriteria & {
  structureTypeClassCode: string[];
  /** From the culvert record, so it only ever matches a culvert. */
  culvertTypeCode: string[];
  /** From the bridge record, so it only ever matches a bridge. */
  superstructureTypeCode: string[];
  /** From the culvert record. */
  culvertMaterialCode: string[];
  /** From the bridge record. */
  deckTypeCode: string[];
  /** The culvert's opening width, in whole millimetres. */
  openingWidthMin: string;
  openingWidthMax: string;
  /** A name picked from LRMOPS's road names, matched exactly. */
  forestServiceRoad: string;
  /** Incomplete Data? — Structure Search's rule: a one-way filter. */
  incomplete: boolean;
  /** Estimated Closure, years `yyyy`. */
  closureYearStart: string;
  closureYearEnd: string;
};

/** PDF to print, CSV to work with — a button each. Legacy offered PDF, Word and Excel. */
export const FORMATS: readonly ReportFormat[] = ['CSV', 'PDF'];

/** Legacy's defaults: nothing set, sorted by project, branch and user km. */
export const EMPTY_CRITERIA: StructureInventorySummaryCriteria = {
  ...EMPTY_COMMON_CRITERIA,
  structureTypeClassCode: [],
  culvertTypeCode: [],
  superstructureTypeCode: [],
  culvertMaterialCode: [],
  deckTypeCode: [],
  openingWidthMin: '',
  openingWidthMax: '',
  forestServiceRoad: '',
  incomplete: false,
  closureYearStart: '',
  closureYearEnd: '',
};
