package ca.bc.gov.nrs.cbr.service.v1;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.cbr.struct.v1.RoadSectionKey;
import ca.bc.gov.nrs.cbr.model.v1.CrossingSiteEntity;
import ca.bc.gov.nrs.cbr.model.v1.CrossingSiteStatusCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.OrgUnitEntity;
import ca.bc.gov.nrs.cbr.struct.v1.HeaderSort;
import ca.bc.gov.nrs.cbr.struct.v1.PagedResponse;
import ca.bc.gov.nrs.cbr.struct.v1.SiteSearchCriteria;
import ca.bc.gov.nrs.cbr.struct.v1.SiteSearchResult;
import ca.bc.gov.nrs.cbr.struct.v1.SiteSortColumn;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Sort;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * Paging, ordering and the mapping to a results row.
 *
 * <p>Against the database rather than a mocked repository, because the two things worth proving here
 * — that the legacy sort survives, and that a site with empty joins still maps — are properties of
 * the generated SQL, not of this class's arithmetic.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import({SiteSearchService.class, RoadNameSortedSearch.class})
class SiteSearchServiceTest {

  @Autowired
  private SiteSearchService service;

  @Autowired
  private EntityManager entityManager;

  @MockitoBean
  private RoadNameService roadNames;

  @BeforeEach
  void clear() {
    // No Forest Service Road filter unless a test says otherwise.
    when(roadNames.sectionsNamed(any())).thenReturn(Optional.empty());
    entityManager.createQuery("DELETE FROM CrossingSiteEntity").executeUpdate();
    entityManager.createQuery("DELETE FROM OrgUnitEntity").executeUpdate();
    entityManager.createQuery("DELETE FROM CrossingSiteStatusCodeEntity").executeUpdate();
  }

  private void givenDistrict(long orgUnitNo, String code, String name) {
    entityManager.persist(
        OrgUnitEntity.builder().orgUnitNo(orgUnitNo).orgUnitCode(code).orgUnitName(name).build());
  }

  private void givenSite(String id, Long orgUnitNo, String roadSectionId, String km) {
    entityManager.persist(CrossingSiteEntity.builder()
        .crossingSiteId(id)
        .orgUnitNo(orgUnitNo)
        .forestFileId("R00123")
        .roadSectionId(roadSectionId)
        .pointOfCommencementDistance(km == null ? null : new BigDecimal(km))
        .capitalRoadInd("N")
        .build());
  }


  /**
   * Detaches everything the fixtures persisted, so a search reads from the database.
   *
   * <p>Without it the query returns the very instances the test built, straight out of the
   * first-level cache — and those were constructed with their associations left null, because the
   * builder sets the scalar {@code ORG_UNIT_NO} rather than an {@code OrgUnitEntity}. Assertions on
   * a joined value would then see null and be testing the fixture rather than the mapping.
   */
  private void flushAndClear() {
    entityManager.flush();
    entityManager.clear();
  }

  private PagedResponse<SiteSearchResult> searchAll(int pageNumber, int pageSize) {
    flushAndClear();
    return service.search(SiteSearchCriteria.builder().build(), pageNumber, pageSize, List.of());
  }

  private java.util.List<String> sortedBy(SiteSortColumn column, Sort.Direction direction) {
    flushAndClear();
    return service.search(SiteSearchCriteria.builder().build(), 0, 20,
            List.of(new HeaderSort<>(column, direction)))
        .content().stream().map(SiteSearchResult::id).toList();
  }

  private void givenNamedSite(String id, String crossingName, String km) {
    entityManager.persist(CrossingSiteEntity.builder()
        .crossingSiteId(id).crossingName(crossingName)
        .pointOfCommencementDistance(km == null ? null : new BigDecimal(km))
        .capitalRoadInd("N").build());
  }

  @Test
  @DisplayName("filters on the BCTS Business Area, and not at all when none is chosen")
  void filtersOnTheBusinessArea() {
    entityManager.persist(CrossingSiteEntity.builder().crossingSiteId("IN-BCTS")
        .businessAreaOrgUnitNo(1773L).capitalRoadInd("N").build());
    entityManager.persist(CrossingSiteEntity.builder().crossingSiteId("OTHER-BCTS")
        .businessAreaOrgUnitNo(1774L).capitalRoadInd("N").build());
    entityManager.persist(CrossingSiteEntity.builder().crossingSiteId("NO-BCTS")
        .capitalRoadInd("N").build());
    flushAndClear();

    assertThat(service.search(SiteSearchCriteria.builder().businessAreaOrgUnit("1773").build(),
        0, 20, List.of()).content()).extracting(SiteSearchResult::id).containsExactly("IN-BCTS");
    assertThat(searchAll(0, 20).content()).hasSize(3);
  }

  @Test
  @DisplayName("sorts by the column whose header was clicked, either way")
  void sortsByAColumn() {
    givenNamedSite("SITE-A", "Riske Cr", "3.0");
    givenNamedSite("SITE-B", "Cattle underpass", "1.0");
    givenNamedSite("SITE-C", "Unnamed", "2.0");

    assertThat(sortedBy(SiteSortColumn.CROSSING_NAME, Sort.Direction.ASC))
        .containsExactly("SITE-B", "SITE-A", "SITE-C");
    assertThat(sortedBy(SiteSortColumn.KILOMETRES, Sort.Direction.DESC))
        .containsExactly("SITE-A", "SITE-C", "SITE-B");
  }

  @Test
  @DisplayName("sorts by LRMOPS's road name over every match, then pages; blank names last")
  void sortsByRoadName() {
    givenDistrict(18L, "DPG", "Prince George");
    givenDistrict(21L, "DKA", "Thompson Rivers");
    givenSite("SITE-A", 18L, "01", "1.0");
    givenSite("SITE-B", 18L, "02", "1.0");
    givenSite("SITE-C", 21L, "03", "1.0");
    givenSite("SITE-D", 21L, null, "1.0");
    when(roadNames.namesOf(any())).thenReturn(Map.of(
        RoadSectionKey.of("R00123", "01"), "Charlie FSR",
        RoadSectionKey.of("R00123", "02"), "alpha FSR",
        RoadSectionKey.of("R00123", "03"), "Bravo FSR"));

    assertThat(sortedBy(SiteSortColumn.FOREST_SERVICE_ROAD, Sort.Direction.ASC))
        .containsExactly("SITE-B", "SITE-C", "SITE-A", "SITE-D");
    assertThat(sortedBy(SiteSortColumn.FOREST_SERVICE_ROAD, Sort.Direction.DESC))
        .containsExactly("SITE-A", "SITE-C", "SITE-B", "SITE-D");

    PagedResponse<SiteSearchResult> second = service.search(SiteSearchCriteria.builder().build(),
        1, 3, List.of(new HeaderSort<>(SiteSortColumn.FOREST_SERVICE_ROAD, Sort.Direction.ASC)));
    assertThat(second.content()).extracting(SiteSearchResult::id).containsExactly("SITE-D");
    assertThat(second.totalElements()).isEqualTo(4);

    // Within a column chosen before it: DPG's sites by road name, then DKA's.
    assertThat(service.search(SiteSearchCriteria.builder().build(), 0, 20, List.of(
            new HeaderSort<>(SiteSortColumn.DISTRICT, Sort.Direction.DESC),
            new HeaderSort<>(SiteSortColumn.FOREST_SERVICE_ROAD, Sort.Direction.ASC)))
        .content()).extracting(SiteSearchResult::id)
        // SITE-D's district is null, which the database places.
        .containsSubsequence("SITE-B", "SITE-A", "SITE-C").hasSize(4);
  }

  @Test
  @DisplayName("sorts by several columns, each breaking the ties of the one before")
  void sortsBySeveralColumns() {
    givenNamedSite("SITE-A", "Same Creek", "1.0");
    givenNamedSite("SITE-B", "Other Creek", "5.0");
    givenNamedSite("SITE-C", "Same Creek", "3.0");
    flushAndClear();

    assertThat(service.search(SiteSearchCriteria.builder().build(), 0, 20, List.of(
            new HeaderSort<>(SiteSortColumn.CROSSING_NAME, Sort.Direction.DESC),
            new HeaderSort<>(SiteSortColumn.KILOMETRES, Sort.Direction.DESC)))
        .content()).extracting(SiteSearchResult::id).containsExactly("SITE-C", "SITE-A", "SITE-B");
  }

  @Test
  @DisplayName("sorts text without regard to case, as a reader expects")
  void sortsTextIgnoringCase() {
    // Binary order puts every capital before every lower-case letter: "Zed" ahead of "apple".
    givenNamedSite("SITE-1", "Zed Creek", null);
    givenNamedSite("SITE-2", "apple Creek", null);

    assertThat(sortedBy(SiteSortColumn.CROSSING_NAME, Sort.Direction.ASC))
        .containsExactly("SITE-2", "SITE-1");
  }

  @Test
  @DisplayName("sorts by a joined column without dropping sites that lack the join")
  void sortsByAJoinedColumnKeepingUnjoinedSites() {
    givenDistrict(18L, "DPG", "Prince George");
    givenDistrict(21L, "DKA", "Thompson Rivers");
    givenSite("IN-DPG", 18L, "01", "1.0");
    givenSite("IN-DKA", 21L, "01", "1.0");
    givenSite("NO-ORG", null, null, null);

    assertThat(sortedBy(SiteSortColumn.DISTRICT, Sort.Direction.DESC))
        .containsSubsequence("IN-DPG", "IN-DKA")
        .contains("NO-ORG")
        .hasSize(3);
  }

  @Test
  @DisplayName("breaks ties on the chosen column by legacy's order, then the site number")
  void breaksTiesStably() {
    // Equal crossing names: the rest of the order decides, and the site number last, so a page
    // boundary never falls between two rows that could swap.
    givenNamedSite("SITE-2", "Same Creek", null);
    givenNamedSite("SITE-1", "Same Creek", null);

    assertThat(sortedBy(SiteSortColumn.CROSSING_NAME, Sort.Direction.DESC))
        .containsExactly("SITE-1", "SITE-2");
  }

  @Test
  @DisplayName("orders by district code, then road, then section, then kilometre — as legacy does")
  void ordersAsLegacyDoes() {
    givenDistrict(18L, "DPG", "Prince George");
    givenDistrict(21L, "DKA", "Thompson Rivers");
    givenSite("DPG-01-20", 18L, "01", "20.0");
    givenSite("DPG-01-10", 18L, "01", "10.0");
    givenSite("DKA-01-99", 21L, "01", "99.0");

    assertThat(searchAll(0, 20).content())
        .extracting(SiteSearchResult::id)
        .containsExactly("DKA-01-99", "DPG-01-10", "DPG-01-20");
  }

  @Test
  @DisplayName("keeps sites with no org unit, which the sort joins must not drop")
  void sortDoesNotDropUnjoinedSites() {
    // The trap this design exists to avoid: two of the four sort keys live on joined tables, and a
    // Pageable's Sort resolves them with an inner join — which would remove exactly the sites the
    // "Incomplete Data?" filter is meant to surface. The ordering is applied inside the
    // specification so the join type can be stated.
    givenDistrict(18L, "DPG", "Prince George");
    givenSite("HAS-ORG", 18L, "01", "1.0");
    givenSite("NO-ORG", null, null, null);

    assertThat(searchAll(0, 20).content())
        .extracting(SiteSearchResult::id)
        .containsExactlyInAnyOrder("HAS-ORG", "NO-ORG");
  }

  @Test
  @DisplayName("maps a site with no joins at all rather than failing the page")
  void mapsSitesWithEmptyJoins() {
    givenSite("ORPHAN", null, null, null);

    assertThat(searchAll(0, 20).content()).singleElement().satisfies(result -> {
      assertThat(result.id()).isEqualTo("ORPHAN");
      assertThat(result.orgUnitCode()).isNull();
      assertThat(result.crossingSiteStatusDescription()).isNull();
      assertThat(result.forestServiceRoad()).isNull();
    });
  }

  @Test
  @DisplayName("maps the joined values a results row shows")
  void mapsJoinedValues() {
    givenDistrict(18L, "DPG", "Prince George");
    entityManager.persist(CrossingSiteStatusCodeEntity.builder()
        .crossingSiteStatusCode("ACT").description("Active")
        .effectiveDate(LocalDateTime.now().minusYears(1))
        .expiryDate(LocalDateTime.now().plusYears(1))
        .updateTimestamp(LocalDateTime.now()).build());
    entityManager.persist(CrossingSiteEntity.builder()
        .crossingSiteId("SITE-1").orgUnitNo(18L).crossingSiteStatusCode("ACT")
        .forestFileId("R00123").roadSectionId("01").crossingName("Deadman Creek")
        .pointOfCommencementDistance(new BigDecimal("12.50")).capitalRoadInd("N").build());
    // The name shown is LRMOPS's, not the view's.
    when(roadNames.namesOf(List.of(RoadSectionKey.of("R00123", "01"))))
        .thenReturn(Map.of(RoadSectionKey.of("R00123", "01"), "BOWRON FSR"));

    assertThat(searchAll(0, 20).content()).singleElement().satisfies(result -> {
      assertThat(result.orgUnitCode()).isEqualTo("DPG");
      assertThat(result.orgUnitName()).isEqualTo("Prince George");
      assertThat(result.forestServiceRoad()).isEqualTo("BOWRON FSR");
      // Code and description both travel: the description is the label, the code decides the
      // colour of the pill it sits in.
      assertThat(result.crossingSiteStatusCode()).isEqualTo("ACT");
      assertThat(result.crossingSiteStatusDescription()).isEqualTo("Active");
      // Keeps the column's own scale: "12.50", not "12.5" and not "1.25E+1".
      assertThat(result.pointOfCommencementDistance()).isEqualTo("12.50");
    });
  }

  @Test
  @DisplayName("reports the true total, not the size of the page")
  void totalIsTheWholeResultSet() {
    givenDistrict(18L, "DPG", "Prince George");
    for (int i = 0; i < 5; i++) {
      givenSite("SITE-" + i, 18L, "0" + i, String.valueOf(i));
    }

    PagedResponse<SiteSearchResult> page = searchAll(0, 2);

    assertThat(page.content()).hasSize(2);
    assertThat(page.totalElements()).isEqualTo(5);
    assertThat(page.totalPages()).isEqualTo(3);
    assertThat(page.pageNumber()).isZero();
  }

  @Test
  @DisplayName("caps the page size, so one request cannot ask for the province")
  void capsPageSize() {
    assertThat(searchAll(0, 100_000).pageSize()).isEqualTo(200);
  }

  @Test
  @DisplayName("falls back to a sane page size and page rather than failing on nonsense")
  void toleratesNonsensePaging() {
    // These arrive as query parameters. A negative page is a 500 from PageRequest otherwise.
    assertThat(searchAll(-1, 0).pageSize()).isEqualTo(20);
    assertThat(searchAll(-1, 0).pageNumber()).isZero();
  }
}
