package ca.bc.gov.nrs.cbr.service.v1;

/**
 * Inspection report status codes shared across services and queries.
 *
 * <p>Most classes still declare the codes they test privately; this holds the one that every query
 * reading inspections has to know about.
 */
public final class InspectionStatuses {

  /**
   * Deleted — set by a P.Eng on an inspection entered in error, from any status, and never undone.
   * The inspection stays, findable on Inspection Search and the structure's Inspections list, but
   * is treated as gone everywhere else: no report counts it, its load rating no longer counts for
   * the structure, its repairs and monitoring items leave the structure's lists, and nothing on it
   * can be changed.
   */
  public static final String DELETED = "DELETED";

  private InspectionStatuses() {}
}
