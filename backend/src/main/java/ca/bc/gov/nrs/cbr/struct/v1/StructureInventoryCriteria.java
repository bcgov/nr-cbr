package ca.bc.gov.nrs.cbr.struct.v1;

/**
 * The criteria the Structure Inventory reports share — the Summary's and the Detailed's forms
 * alike — so the filters, the order and the criteria line are written once for both.
 *
 * <p>Both have the construction filters, the Summary's first and the Detailed's since the business
 * laid its form out (2026-12-01), along with Forest Service Road, Incomplete Data? and Estimated
 * Closure.
 */
public interface StructureInventoryCriteria {

  /** Designated Maintainer — the site's client. */
  String clientNumber();

  String clientLocationCode();

  String siteStatusCode();

  /** "Downrated Structure?" — legacy's {@code downloadRated} as the reports define it. */
  Boolean downrated();

  String siteTypeCode();

  String kiloStart();

  String kiloEnd();

  /** Area, legacy's: an Area's number, matching each site whose district rolls up into it. */
  String areaOrgUnit();

  /** Forest District. */
  String orgUnit();

  /** BCTS Business Area. */
  String businessAreaOrgUnit();

  String managementOrgUnit();

  String forestFileId();

  /** "Br." — the road section. */
  String roadSectionId();

  /** The year range on {@code YEAR_BUILT}. */
  String yearBuiltStart();

  String yearBuiltEnd();

  String specialAccessCode();

  Boolean capitalRoad();

  /** From the bridge record. */
  String portableSuperstructureStatusCode();

  /** "Estimated Load Restriction" — {@code FULL_LOG_HAUL_TRFFC_RPLCMNT_DT}. */
  String loadRestrictionYearStart();

  String loadRestrictionYearEnd();

  /** "Estimated Replacement" — {@code LIGHT_VEHICLE_TRFFC_RPLCMNT_DT}. */
  String replacementYearStart();

  String replacementYearEnd();

  /** Type/Class — the structure's. */
  String structureTypeClassCode();

  /** The bridge row's. */
  String superstructureTypeCode();

  String deckTypeCode();

  /** The culvert row's. */
  String culvertTypeCode();

  String culvertMaterialCode();

  /** The culvert's opening width, whole millimetres. */
  String openingWidthMin();

  String openingWidthMax();

  /** A name LRMOPS gives, matched on its road sections. */
  String forestServiceRoad();

  /** "Incomplete Data?" — Structure Search's rule, the structure page's. */
  Boolean incomplete();

  /** "Estimated Closure" — {@code ESTIMATED_CLOSURE_DATE}'s year. */
  String closureYearStart();

  String closureYearEnd();

  StructureInventorySort sortBy();

  /** The order asked for, or legacy's default: project, branch, user km. */
  default StructureInventorySort sortOrDefault() {
    return sortBy() == null ? StructureInventorySort.PROJECT_BRANCH_USER_KM : sortBy();
  }
}
