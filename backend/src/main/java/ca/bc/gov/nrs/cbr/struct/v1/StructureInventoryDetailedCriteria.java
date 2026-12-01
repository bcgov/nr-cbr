package ca.bc.gov.nrs.cbr.struct.v1;

import jakarta.validation.constraints.Pattern;
import lombok.Builder;

/**
 * The Structure Inventory – Detailed report's criteria (legacy CBR007), bound from query
 * parameters.
 *
 * <p>Legacy's {@code StructureInventoryDetailReportForm}, plus — as the business laid the form out
 * (2026-12-01) — the Summary's construction filters, Forest Service Road, Incomplete Data? and
 * Estimated Closure: the Summary's criteria, field for field. Every criterion is optional — with none set, the report covers every
 * active structure in the province, as legacy's does.
 */
@Builder
public record StructureInventoryDetailedCriteria(
    String clientNumber,
    String clientLocationCode,
    String siteStatusCode,
    Boolean downrated,
    String siteTypeCode,
    @Pattern(regexp = SiteSearchCriteria.DECIMAL, message = StructureSearchCriteria.INVALID_KILOMETRES)
    String kiloStart,
    @Pattern(regexp = SiteSearchCriteria.DECIMAL, message = StructureSearchCriteria.INVALID_KILOMETRES)
    String kiloEnd,
    /** Area, legacy's: an Area's number, matching each site whose district rolls up into it. */
    String areaOrgUnit,
    String orgUnit,
    String businessAreaOrgUnit,
    String managementOrgUnit,
    String forestFileId,
    String roadSectionId,
    /** "Year Built" on the form — {@code YEAR_BUILT}. */
    @Pattern(regexp = StructureSearchCriteria.YEAR, message = StructureSearchCriteria.INVALID_YEAR)
    String yearBuiltStart,
    @Pattern(regexp = StructureSearchCriteria.YEAR, message = StructureSearchCriteria.INVALID_YEAR)
    String yearBuiltEnd,
    String specialAccessCode,
    Boolean capitalRoad,
    String portableSuperstructureStatusCode,
    @Pattern(regexp = StructureSearchCriteria.YEAR, message = StructureSearchCriteria.INVALID_YEAR)
    String loadRestrictionYearStart,
    @Pattern(regexp = StructureSearchCriteria.YEAR, message = StructureSearchCriteria.INVALID_YEAR)
    String loadRestrictionYearEnd,
    @Pattern(regexp = StructureSearchCriteria.YEAR, message = StructureSearchCriteria.INVALID_YEAR)
    String replacementYearStart,
    @Pattern(regexp = StructureSearchCriteria.YEAR, message = StructureSearchCriteria.INVALID_YEAR)
    String replacementYearEnd,
    String structureTypeClassCode,
    String superstructureTypeCode,
    String deckTypeCode,
    String culvertTypeCode,
    String culvertMaterialCode,
    /** The culvert's opening width, whole millimetres. */
    @Pattern(regexp = StructureInventorySummaryCriteria.OPENING_WIDTH,
        message = StructureInventorySummaryCriteria.INVALID_OPENING_WIDTH)
    String openingWidthMin,
    @Pattern(regexp = StructureInventorySummaryCriteria.OPENING_WIDTH,
        message = StructureInventorySummaryCriteria.INVALID_OPENING_WIDTH)
    String openingWidthMax,
    /** A name LRMOPS gives, matched on its road sections. */
    String forestServiceRoad,
    /** "Incomplete Data?" — Structure Search's rule. */
    Boolean incomplete,
    /** "Estimated Closure" — {@code ESTIMATED_CLOSURE_DATE}'s year. */
    @Pattern(regexp = StructureSearchCriteria.YEAR, message = StructureSearchCriteria.INVALID_YEAR)
    String closureYearStart,
    @Pattern(regexp = StructureSearchCriteria.YEAR, message = StructureSearchCriteria.INVALID_YEAR)
    String closureYearEnd,
    /** Legacy's default when unset: project, branch, user km. */
    StructureInventorySort sortBy
) implements StructureInventoryCriteria {}
