package ca.bc.gov.nrs.cbr.struct.v1;

import java.util.List;

/**
 * The whole inspection record, as its page's Save inspection sends it: every field of the
 * Inspection, Condition and Hydraulic hazards tabs, saved together or not at all. Repairs,
 * monitoring items and files keep their own saves.
 *
 * @param inspection        the Inspection section: status, date, inspector, company, cost,
 *                          Detailed inspection recommended
 * @param inspectionComment the inspector's comments
 * @param pengComment       the P.Eng's comments; a P.Eng's to change
 * @param loadRating        the inspection's load rating, GVW tonnes, a whole number from 0 to
 *                          999999, or null; recorded before the review, it counts as the
 *                          structure's only once the inspection is Reviewed
 * @param condition         every answer of every question group the structure is asked; an answer
 *                          of those groups left out is no longer answered
 * @param hazards           the Hydraulic hazards tab
 * @param review            the review, when Save inspection is the acceptance dialog's Accept: the
 *                          record is saved at the status it has, then reviewed, in one transaction
 */
public record InspectionRecordRequest(
    InspectionUpdateRequest inspection,
    String inspectionComment,
    String pengComment,
    Long loadRating,
    List<InspectionCreateRequest.Item> condition,
    HazardsUpdateRequest hazards,
    InspectionReviewRequest review) {}
