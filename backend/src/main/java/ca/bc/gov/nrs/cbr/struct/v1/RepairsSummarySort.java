package ca.bc.gov.nrs.cbr.struct.v1;

/**
 * The Repairs Summary's "Sort By" — legacy's orders, every one ascending.
 *
 * <p>Road Name, KM User is by LRMOPS's road name: CBR's database has none to sort on (2026-11-25),
 * so the query orders by user km and the report then sorts by the names it looks up, keeping that
 * order within each — a name LRMOPS lacks last ({@code RepairsSummaryService}; business,
 * 2026-12-01).
 */
public enum RepairsSummarySort {
  PROJECT_BRANCH_KM("Project Number, Branch, KM (Asc)"),
  ROAD_NAME_USER_KM("Road Name, KM User"),
  SITE_ID("Site Id");

  private final String label;

  RepairsSummarySort(String label) {
    this.label = label;
  }

  /** As the report's criteria line prints it — legacy's wording. */
  public String label() {
    return label;
  }
}
