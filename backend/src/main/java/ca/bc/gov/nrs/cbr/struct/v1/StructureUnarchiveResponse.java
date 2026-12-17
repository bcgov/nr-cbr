package ca.bc.gov.nrs.cbr.struct.v1;

/**
 * What an unarchive did.
 *
 * @param unarchivedCount how many structures were unarchived — every requested one that exists,
 *                        already-active ones included, as archive counts them
 */
public record StructureUnarchiveResponse(int unarchivedCount) {}
