package ca.bc.gov.nrs.cbr.struct.v1;

/**
 * The Inspections Due reports' order: within the forest district, then by branch, kilometre and
 * user kilometre — legacy's {@code createSearch}.
 *
 * <p>Forest Service Road, legacy's other order, is by LRMOPS's road name: CBR's database has none
 * to sort on (2026-11-25), so the report sorts its lines by the names it looks up
 * ({@code InspectionsDueRows}), the query's order kept within each name. The screen's default for
 * both Due reports (business, 2026-12-01); a request with no sort keeps Project File ID#.
 */
public enum InspectionsDueSort {
  FOREST_SERVICE_ROAD("Forest Service Road"),
  FOREST_FILE_ID("Project File ID#");

  private final String label;

  InspectionsDueSort(String label) {
    this.label = label;
  }

  /** As the reports' criteria lines print it — legacy's wording. */
  public String label() {
    return label;
  }
}
