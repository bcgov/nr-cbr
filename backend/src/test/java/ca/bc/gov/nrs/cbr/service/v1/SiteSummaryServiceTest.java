package ca.bc.gov.nrs.cbr.service.v1;

import static org.assertj.core.api.Assertions.assertThat;

import ca.bc.gov.nrs.cbr.model.v1.CbrOrgUnitEntity;
import ca.bc.gov.nrs.cbr.model.v1.CrossingSiteEntity;
import ca.bc.gov.nrs.cbr.model.v1.CrossingSiteStatusCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.OrgUnitEntity;
import ca.bc.gov.nrs.cbr.security.LoggedUserHelper;
import ca.bc.gov.nrs.cbr.struct.v1.SiteSummaryCriteria;
import ca.bc.gov.nrs.cbr.support.RoadNamesStub;
import jakarta.persistence.EntityManager;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.zip.ZipInputStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * Site – Summary, against the database: Site Search's criteria select the sites, so this proves
 * the report's own part — the Area beside them, the columns, the order and the KMZ.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import({SiteSummaryService.class, StructureInventoryReportSupport.class})
class SiteSummaryServiceTest {

  private static final LocalDateTime PAST = LocalDateTime.now().minusYears(10);
  private static final LocalDateTime FUTURE = LocalDateTime.now().plusYears(10);

  @Autowired
  private SiteSummaryService service;

  @Autowired
  private EntityManager entityManager;

  @MockitoBean
  private RoadNameService roadNames;

  @MockitoBean
  private LoggedUserHelper loggedUser;

  @MockitoBean
  private ConfigurationService codes;

  @BeforeEach
  void setUp() {
    RoadNamesStub.stub(roadNames).name("R00123", "01", "Bowron FSR");
    for (String entity : List.of("CrossingSiteEntity", "OrgUnitEntity", "CbrOrgUnitEntity",
        "CrossingSiteStatusCodeEntity")) {
      entityManager.createQuery("DELETE FROM " + entity).executeUpdate();
    }
    entityManager.persist(CrossingSiteStatusCodeEntity.builder()
        .crossingSiteStatusCode("ACT").description("Active").build());
    // DPG rolls up into Area 1, DKA into Area 2.
    for (Object[] unit : List.of(new Object[] {18L, "DPG", 1L}, new Object[] {21L, "DKA", 2L})) {
      entityManager.persist(OrgUnitEntity.builder().orgUnitNo((Long) unit[0])
          .orgUnitCode((String) unit[1]).orgUnitName(unit[1] + " District").build());
      entityManager.persist(CbrOrgUnitEntity.builder().orgUnitNo((Long) unit[0])
          .orgUnitCode((String) unit[1]).orgUnitName(unit[1] + " District").orgLevelCode("D")
          .orgUnitType("D").rollupAreaNo((Long) unit[2]).effectiveDate(PAST).expiryDate(FUTURE)
          .build());
    }
    entityManager.persist(CrossingSiteEntity.builder()
        .crossingSiteId("62-002").orgUnitNo(18L).forestFileId("R00123").roadSectionId("01")
        .pointOfCommencementDistance(new BigDecimal("12.50")).crossingName("Deadman Creek")
        .crossingSiteStatusCode("ACT").capitalRoadInd("N")
        .latitude(new BigDecimal("53.912345")).longitude(new BigDecimal("-122.749000")).build());
    entityManager.persist(CrossingSiteEntity.builder()
        .crossingSiteId("62-001").orgUnitNo(18L).capitalRoadInd("N").build());
    entityManager.persist(CrossingSiteEntity.builder()
        .crossingSiteId("70-001").orgUnitNo(21L).capitalRoadInd("Y").build());
    entityManager.flush();
    entityManager.clear();
  }

  private static SiteSummaryCriteria.SiteSummaryCriteriaBuilder criteria() {
    return SiteSummaryCriteria.builder();
  }

  @Test
  @DisplayName("writes Site Search's columns and the site's coordinates, in Site Search's order")
  void writesTheColumns() {
    assertThat(SiteSummaryService.CSV_COLUMNS).containsExactly("Site #", "District Code",
        "Forest Service Road", "KM", "Crossing Name", "Project File ID#-Br.", "Status",
        "Latitude", "Longitude");

    List<List<String>> rows = service.rows(criteria().build());

    // District code, road section (none first in H2), kilometre, Site #.
    assertThat(rows).extracting(row -> row.get(0)).containsExactlyInAnyOrder(
        "62-001", "62-002", "70-001");
    assertThat(rows.get(rows.size() - 1).get(0)).isEqualTo("62-002");
    assertThat(rows).filteredOn(row -> row.get(0).equals("62-002")).singleElement()
        .isEqualTo(List.of("62-002", "DPG", "Bowron FSR", "12.5", "Deadman Creek", "R00123-01",
            "Active", "53.912345", "-122.749"));
    assertThat(rows).filteredOn(row -> row.get(0).equals("62-001")).singleElement()
        .isEqualTo(List.of("62-001", "DPG", "", "", "", "", "", "", ""));
  }

  @Test
  @DisplayName("filters on the Area beside Site Search's criteria")
  void filtersOnTheArea() {
    assertThat(service.rows(criteria().areaOrgUnit("2").build()))
        .extracting(row -> row.get(0)).containsExactly("70-001");
    assertThat(service.rows(criteria().areaOrgUnit("1").capitalRoad(true).build())).isEmpty();
    assertThat(service.rows(criteria().orgUnit("18,21").capitalRoad(true).build()))
        .extracting(row -> row.get(0)).containsExactly("70-001");
  }

  @Test
  @DisplayName("maps the sites with coordinates, a placemark each named by its Site #")
  void mapsTheSites() throws IOException {
    ReportFile kmz = service.kmz(criteria().build());

    assertThat(kmz.filename()).matches("SiteSummaryReport_\\d{4}-\\d{2}-\\d{2}\\.kmz");
    assertThat(kmz.mediaType()).hasToString("application/vnd.google-earth.kmz");
    String kml;
    try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(kmz.content()))) {
      assertThat(zip.getNextEntry().getName()).isEqualTo("doc.kml");
      kml = new String(zip.readAllBytes(), StandardCharsets.UTF_8);
    }
    assertThat(kml).contains("<name>SiteSummaryReport.kmz</name>")
        .contains("<Placemark><name>62-002</name>")
        .contains("<coordinates>-122.749,53.912345,0</coordinates>")
        .doesNotContain("<name>62-001</name>").doesNotContain("<name>70-001</name>");
  }
}
