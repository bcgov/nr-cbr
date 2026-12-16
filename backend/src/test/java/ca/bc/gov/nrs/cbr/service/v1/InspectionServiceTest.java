package ca.bc.gov.nrs.cbr.service.v1;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.cbr.exception.InspectionDeletedException;
import ca.bc.gov.nrs.cbr.exception.InspectionNotFoundException;
import ca.bc.gov.nrs.cbr.model.v1.CrossingStructureEntity;
import ca.bc.gov.nrs.cbr.model.v1.InspectionReportStatusCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.InspectionReportStatusEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureInspectionEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureLoadRatingEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureRepairEntity;
import ca.bc.gov.nrs.cbr.repository.v1.CrossingStructureRepository;
import ca.bc.gov.nrs.cbr.repository.v1.InspectionReportStatusRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureInspectionRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureRepairRepository;
import ca.bc.gov.nrs.cbr.security.LoggedUserHelper;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * Deleting an inspection — marking it Deleted — against a real database: nothing is removed, the
 * status is final, and the structure's load rating no longer counts the inspection's.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import({InspectionService.class, LoadRatingService.class})
class InspectionServiceTest {

  private static final long STRUCTURE = 100L;
  private static final long INSPECTION = 42L;

  @Autowired
  private InspectionService service;
  @Autowired
  private EntityManager entityManager;
  @Autowired
  private StructureInspectionRepository inspections;
  @Autowired
  private CrossingStructureRepository structures;
  @Autowired
  private InspectionReportStatusRepository statusHistory;
  @Autowired
  private StructureRepairRepository repairs;

  @MockitoBean
  private LoggedUserHelper loggedUser;

  /**
   * Status ids set here count down from below anything the sequence hands out, so the row the
   * service adds is the newest — the current status is the highest id.
   */
  private long nextId = -1000L;

  @BeforeEach
  void given() {
    when(loggedUser.getLoggedUserId()).thenReturn("IDIR\\PENG");
    entityManager.persist(CrossingStructureEntity.builder()
        .crossingStructureId(STRUCTURE)
        .crossingStructureName("BR000001")
        .structureTypeClassCode("BRDG")
        .closeProximityInd("N")
        .activeInd("Y")
        .loadRatingUnknownIndicator("N")
        .currentLoadRating(new BigDecimal("35"))
        .build());
    givenStatusCode(InspectionStatuses.DELETED);
  }

  private void givenStatusCode(String code) {
    if (entityManager.find(InspectionReportStatusCodeEntity.class, code) == null) {
      entityManager.persist(InspectionReportStatusCodeEntity.builder()
          .inspectionReportStatusCode(code).description(code)
          .effectiveDate(LocalDateTime.now().minusYears(20))
          .expiryDate(LocalDateTime.now().plusYears(10))
          .updateTimestamp(LocalDateTime.now()).build());
    }
  }

  private void givenInspection(long id, LocalDate date, String status) {
    entityManager.persist(StructureInspectionEntity.builder()
        .inspectionId(id)
        .crossingStructureId(STRUCTURE)
        .inspectionDate(date)
        .siteAtTimeOfInspection("site-1")
        .build());
    givenStatusCode(status);
    entityManager.persist(InspectionReportStatusEntity.builder()
        .inspectionReportStatusId(nextId++)
        .inspectionId(id)
        .inspectionReportStatusCode(status)
        .entryUserid("IDIR\\TESTER")
        .entryTimestamp(LocalDateTime.now())
        .build());
  }

  private void givenRating(long inspectionId, String rating, LocalDateTime at) {
    entityManager.persist(StructureLoadRatingEntity.builder()
        .crossingStructureId(STRUCTURE).inspectionId(inspectionId)
        .loadRating(new BigDecimal(rating)).entryTimestamp(at).build());
  }

  private void flush() {
    entityManager.flush();
    entityManager.clear();
  }

  private String currentStatus(long id) {
    return inspections.findById(id).orElseThrow().getCurrentStatus().getInspectionReportStatusCode();
  }

  @ParameterizedTest(name = "from {0}")
  @ValueSource(strings = {"OFL", "PRO", "SUB", "REJ", "RVD", "ACC"})
  @DisplayName("marks it Deleted from any status, with who did it, keeping everything")
  void marksDeleted(String status) {
    givenInspection(INSPECTION, LocalDate.of(2026, 6, 15), status);
    entityManager.persist(StructureRepairEntity.builder()
        .crossingStructureId(STRUCTURE).inspectionId(INSPECTION).build());
    flush();

    service.delete(INSPECTION);
    flush();

    assertThat(currentStatus(INSPECTION)).isEqualTo("DELETED");
    assertThat(statusHistory.findAll()).filteredOn(row -> "DELETED".equals(
        row.getInspectionReportStatusCode())).singleElement()
        .extracting(InspectionReportStatusEntity::getEntryUserid).isEqualTo("IDIR\\PENG");
    assertThat(statusHistory.findAll()).hasSize(2);
    assertThat(repairs.findAll()).hasSize(1);
  }

  @Test
  @DisplayName("404s when there is no such inspection")
  void missing() {
    assertThatThrownBy(() -> service.delete(404L)).isInstanceOf(InspectionNotFoundException.class);
  }

  @Test
  @DisplayName("409s once it is Deleted: Deleted is final")
  void alreadyDeleted() {
    givenInspection(INSPECTION, LocalDate.of(2026, 6, 15), "DELETED");
    flush();

    assertThatThrownBy(() -> service.delete(INSPECTION))
        .isInstanceOf(InspectionDeletedException.class)
        .hasMessageContaining("already deleted");
  }

  @Test
  @DisplayName("takes the reviewed inspection's rating off the structure, falling back to the one "
      + "before")
  void dropsItsLoadRating() {
    givenInspection(1L, LocalDate.of(2024, 1, 1), "RVD");
    givenRating(1L, "20", LocalDateTime.of(2024, 1, 1, 9, 0));
    givenInspection(INSPECTION, LocalDate.of(2026, 6, 15), "RVD");
    givenRating(INSPECTION, "35", LocalDateTime.of(2026, 6, 15, 9, 0));
    flush();

    service.delete(INSPECTION);
    flush();

    assertThat(structures.findById(STRUCTURE).orElseThrow().getCurrentLoadRating())
        .isEqualByComparingTo("20");
  }

  @Test
  @DisplayName("leaves the structure with no rating when the Deleted one was its only one")
  void noRatingLeft() {
    givenInspection(INSPECTION, LocalDate.of(2026, 6, 15), "RVD");
    givenRating(INSPECTION, "35", LocalDateTime.of(2026, 6, 15, 9, 0));
    flush();

    service.delete(INSPECTION);
    flush();

    CrossingStructureEntity structure = structures.findById(STRUCTURE).orElseThrow();
    assertThat(structure.getCurrentLoadRating()).isNull();
    assertThat(structure.getLoadRatingUnknownIndicator()).isEqualTo("N");
  }
}
