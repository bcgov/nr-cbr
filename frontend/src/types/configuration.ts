/**
 * Reference data served by `/api/v1/configuration/*` — the lists that fill the UI's dropdowns.
 *
 * <p>These live here rather than beside the screen that first needed them because every screen
 * needs the same lists: CBR has 37 code tables and they all share one shape (a code and a
 * description), so a type per consumer would be 37 copies of the same two fields.
 */

/** One entry of a code table. Mirrors the backend's `CodeOptionResponse`. */
export type CodeOption = {
  code: string;
  description: string;
};

/**
 * An org-unit entry — Forest District and Management Area both use this shape. Mirrors the
 * backend's `OrgUnitResponse`.
 *
 * <p>`orgUnitNo` is the submitted value; the code and name are what the user reads. The code is not
 * unique across the whole org hierarchy, which is why it is not the value.
 */
export type OrgUnitOption = {
  orgUnitNo: string;
  orgUnitCode: string;
  orgUnitName: string;
};

/**
 * An Area — one of the ministry's three old forest regions, which the reports filter by as
 * legacy's did — with the org-unit numbers of the current forest districts in it.
 */
export type AreaOption = OrgUnitOption & {
  districts: string[];
};

/** The Carbon `Tag` colours this application uses. */
export type StatusTagType =
  | 'red'
  | 'magenta'
  | 'purple'
  | 'blue'
  | 'cyan'
  | 'teal'
  | 'green'
  | 'gray'
  | 'cool-gray'
  | 'warm-gray';

/**
 * One option of Inspection Search's Reviewed By select: a user holding `CBR_INSPECTION_REVIEWER`,
 * from CSS — the backend's `InspectionReviewerResponse`.
 */
export type InspectionReviewerOption = {
  /** The submitted value, as CBR stores user IDs: `IDIR\JSMITH`. */
  userId: string;
  /** "Last, First", as legacy labels a reviewer. */
  displayName: string;
};

/** The Details tab's Bridge card lists — the backend's `BridgeCodesResponse`, current codes only. */
export type BridgeCodes = {
  superstructureTypes: CodeOption[];
  deckTypes: CodeOption[];
  runningSurfaces: CodeOption[];
  curbTypes: CodeOption[];
  abutments: CodeOption[];
};

/** Load Rating Details' lists — the backend's `LoadRatingCodesResponse`, current codes only. */
export type LoadRatingCodes = {
  loadPostingSigns: CodeOption[];
  /** Each with the design load rating it fixes, or null when that rating is typed. */
  designVehicles: (CodeOption & { designLoadRating: number | null })[];
  /** Each with the changes of rating it is offered for when adding: INC, DEC, NOC, or UNDEF. */
  reasons: (CodeOption & { deltas: string[] })[];
};

/**
 * A document or photo's types — the backend's `AttachmentTypeCodesResponse`, current codes only,
 * each list in the business's order: a PDF's Document type, any other file's Photo view.
 */
export type AttachmentTypeCodes = {
  photoViews: CodeOption[];
  documentTypes: CodeOption[];
};

/** The Details tab's Culvert card lists — the backend's `CulvertCodesResponse`, current codes only. */
export type CulvertCodes = {
  culvertTypes: CodeOption[];
  materials: CodeOption[];
  headwallLocations: CodeOption[];
  openBottomSubstructures: CodeOption[];
};
