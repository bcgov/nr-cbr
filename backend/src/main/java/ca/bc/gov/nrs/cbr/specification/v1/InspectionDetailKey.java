package ca.bc.gov.nrs.cbr.specification.v1;

/**
 * An inspection the Detail prints, with what its Road Name, User KM order needs beside the query's:
 * its Structure #, and the road section whose LRMOPS name it sorts by.
 */
public record InspectionDetailKey(
    Long inspectionId, String structureName, String forestFileId, String roadSectionId) {
}
