package ca.bc.gov.nrs.cbr.service.v1;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.cbr.exception.FieldValidationException;
import ca.bc.gov.nrs.cbr.exception.InspectionLockedException;
import ca.bc.gov.nrs.cbr.model.v1.CrossingStructureEntity;
import ca.bc.gov.nrs.cbr.model.v1.InspectionReportStatusCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.InspectionReportStatusEntity;
import ca.bc.gov.nrs.cbr.model.v1.LoadRatingReasonXrefEntity;
import ca.bc.gov.nrs.cbr.model.v1.ReviewCheckLevelCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.StrctreLoadRatingRsnCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureInspectionEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureInspectionReviewerEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureLoadRatingEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureMonitorItemEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureRepairEntity;
import ca.bc.gov.nrs.cbr.security.LoggedUserHelper;
import ca.bc.gov.nrs.cbr.struct.v1.InspectionCommentRequest;
import ca.bc.gov.nrs.cbr.struct.v1.InspectionReviewRequest;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/** A P.Eng's review of an inspection — legacy's Accept dialog — and the PEng Comments. */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import({InspectionReviewService.class, LoadRatingService.class})
class InspectionReviewServiceTest {

  private static final LocalDateTime PAST = LocalDateTime.of(2000, 1, 1, 0, 0);
  private static final LocalDate DAY = LocalDate.of(2024, 5, 1);
  private static final String PENG = "IDIR\\PENG";

  @Autowired
  private InspectionReviewService service;

  @Autowired
  private EntityManager entityManager;

  @MockitoBean
  private LoggedUserHelper loggedUser;

  /** Its rule and its PDF are its own test's; here, only that a save asks for it. */
  @MockitoBean
  private InspectionAuditRecorder audit;

  /** {@link #PENG}'s row. */
  private long reviewerId;

  @BeforeEach
  void setUp() {
    when(loggedUser.getLoggedUserId()).thenReturn("idir\\peng");
    entityManager.persist(CrossingStructureEntity.builder().crossingStructureId(7L)
        .crossingStructureName("B7").structureTypeClassCode("PB").activeInd("Y")
        .closeProximityInd("N").portableStructureInd("N").loadRatingUnknownIndicator("Y")
        .routineInspectionFrequency("3").nextPlannedInspectionDate(DAY).build());
    for (String status : List.of("PRO", "SUB", "RVD", "ACC", "REJ")) {
      entityManager.persist(InspectionReportStatusCodeEntity.builder()
          .inspectionReportStatusCode(status).description(status).effectiveDate(PAST)
          .expiryDate(PAST.plusYears(999)).updateTimestamp(PAST).build());
    }
    for (String code : List.of("INSP", "OTHR", "DOWN", "HIST")) {
      entityManager.persist(StrctreLoadRatingRsnCodeEntity.builder()
          .strctreLoadRatingRsnCode(code).description(code).effectiveDate(PAST)
          .expiryDate(PAST.plusYears(999)).build());
    }
    for (String level : List.of("LVL1", "LVL2", "LVL3")) {
      entityManager.persist(ReviewCheckLevelCodeEntity.builder().reviewCheckLevelCode(level)
          .description(level).effectiveDate(PAST).expiryDate(PAST.plusYears(999)).build());
    }
    entityManager.persist(ReviewCheckLevelCodeEntity.builder().reviewCheckLevelCode("OLD")
        .description("Old").effectiveDate(PAST).expiryDate(PAST.plusDays(1)).build());
    entityManager.persist(new LoadRatingReasonXrefEntity("INSP", "INC"));
    entityManager.persist(new LoadRatingReasonXrefEntity("DOWN", "DEC"));
    entityManager.persist(new LoadRatingReasonXrefEntity("OTHR", "UNDEF"));
    entityManager.persist(new LoadRatingReasonXrefEntity("HIST", "UNDEF"));
    StructureInspectionReviewerEntity reviewer = StructureInspectionReviewerEntity.builder()
        .userid(PENG).firstName("Pat").lastName("Eng").activeInd("Y").build();
    entityManager.persist(reviewer);
    reviewerId = reviewer.getInspectionReviewerId();
    entityManager.persist(StructureRepairEntity.builder().crossingStructureId(7L)
        .repairNumber(1L).repairStatusCode("SUG").description("Deck").build());
    entityManager.persist(StructureMonitorItemEntity.builder().crossingStructureId(7L)
        .monitorNumber(1L).monitoringStatusCode("SUG").description("Scour").build());
  }

  private void inspection(long id, String status, String type) {
    entityManager.persist(StructureInspectionEntity.builder().inspectionId(id)
        .crossingStructureId(7L).inspectionDate(DAY).inspectorName("Jo")
        .inspectorCompanyName("Co").strctreInspectionTypeCode(type)
        .siteAtTimeOfInspection("S1").pengInspectionReqInd("N").build());
    entityManager.persist(InspectionReportStatusEntity.builder()
        .inspectionReportStatusId(-id).inspectionId(id).inspectionReportStatusCode(status)
        .entryUserid("IDIR\\X").entryTimestamp(PAST).build());
    entityManager.flush();
    entityManager.clear();
  }

  private static InspectionReviewRequest review(Long rating, String reason, String comment) {
    return new InspectionReviewRequest(rating, reason, comment, DAY.plusYears(2), 2, false,
        "LVL1", "PE", DAY);
  }

  private Map<String, String> refused(long id, InspectionReviewRequest request) {
    try {
      service.review(id, request);
    } catch (FieldValidationException refusal) {
      return refusal.getFieldErrors();
    }
    throw new AssertionError("Expected the review to be refused");
  }

  private <T> T found(Class<T> type, Object id) {
    entityManager.flush();
    entityManager.clear();
    return entityManager.find(type, id);
  }

  @Test
  @DisplayName("marks it Reviewed, bound to the reviewer, with its rating, schedule and follow-ups")
  void reviews() {
    inspection(41L, "SUB", "ROUT");

    service.review(41L, review(40L, "INSP", "  Seen at the inspection.  "));
    verify(audit).afterCommit(41L);

    StructureInspectionEntity inspection = found(StructureInspectionEntity.class, 41L);
    assertThat(inspection.getCurrentStatus().getInspectionReportStatusCode()).isEqualTo("RVD");
    assertThat(inspection.getInspectionReviewerId()).isEqualTo(reviewerId);
    assertThat(inspection.getPengReviewerDate()).isNotNull();
    StructureLoadRatingEntity rating = entityManager.createQuery(
        "SELECT r FROM StructureLoadRatingEntity r WHERE r.inspectionId = 41",
        StructureLoadRatingEntity.class).getSingleResult();
    assertThat(rating.getLoadRating()).isEqualByComparingTo(BigDecimal.valueOf(40));
    assertThat(rating.getReasonCode()).isEqualTo("INSP");
    // Words are kept with any reason, not Other's alone (UAT, 2026-11).
    assertThat(rating.getReasonComment()).isEqualTo("Seen at the inspection.");
    assertThat(rating.getSiteAtTimeOfLoadRating()).isEqualTo("S1");

    CrossingStructureEntity structure = found(CrossingStructureEntity.class, 7L);
    assertThat(structure.getCurrentLoadRating()).isEqualByComparingTo(BigDecimal.valueOf(40));
    assertThat(structure.getLoadRatingUnknownIndicator()).isEqualTo("N");
    assertThat(structure.getRoutineInspectionFrequency()).isEqualTo("2");
    assertThat(structure.getNextPlannedInspectionDate()).isEqualTo(DAY.plusYears(2));
    assertThat(entityManager.createQuery(
        "SELECT r.repairStatusCode FROM StructureRepairEntity r", String.class)
        .getResultList()).containsOnly("REQ");
    assertThat(entityManager.createQuery(
        "SELECT m.monitoringStatusCode FROM StructureMonitorItemEntity m", String.class)
        .getResultList()).containsOnly("REQ");
  }

  @Test
  @DisplayName("keeps the level of check, the checker's initials and the date of check")
  void keepsTheCheck() {
    inspection(41L, "SUB", "ROUT");

    service.review(41L, new InspectionReviewRequest(40L, "INSP", null, DAY.plusYears(2), 2,
        false, "LVL3", " JD ", DAY));

    StructureInspectionEntity reviewed = found(StructureInspectionEntity.class, 41L);
    assertThat(reviewed.getReviewCheckLevelCode()).isEqualTo("LVL3");
    assertThat(reviewed.getCheckerInitials()).isEqualTo("JD");
    assertThat(reviewed.getCheckDate()).isEqualTo(DAY);
    assertThat(service.checkLevels()).extracting("code").containsExactly("LVL1", "LVL2", "LVL3");
  }

  @Test
  @DisplayName("needs a current level of check, the checker's initials and a date not after today")
  void checkRules() {
    inspection(41L, "SUB", "ROUT");

    assertThat(refused(41L, new InspectionReviewRequest(40L, "INSP", null, DAY.plusYears(2), 2,
        false, null, " ", null))).containsOnly(
            Map.entry("checkLevelCode", "Check level is required."),
            Map.entry("checkerInitials", "Checker's initials is required."),
            Map.entry("checkDate", "Date of check is required."));
    assertThat(refused(41L, new InspectionReviewRequest(40L, "INSP", null, DAY.plusYears(2), 2,
        false, "OLD", "x".repeat(11), LocalDate.now().plusDays(2)))).containsOnly(
            Map.entry("checkLevelCode", "Choose a check level from the list."),
            Map.entry("checkerInitials", "Checker's initials can be at most 10 characters."),
            Map.entry("checkDate", "Date of check must not be after today."));
  }

  @Test
  @DisplayName("keeps the next planned inspection of a structure inspected other than routinely")
  void unplannedKeepsTheSchedule() {
    inspection(41L, "SUB", "UNP");

    service.review(41L, new InspectionReviewRequest(40L, "INSP", null, null, 4, true, "LVL2",
        "AB", DAY));

    CrossingStructureEntity structure = found(CrossingStructureEntity.class, 7L);
    assertThat(structure.getNextPlannedInspectionDate()).isEqualTo(DAY);
    assertThat(structure.getRoutineInspectionFrequency()).isEqualTo("4");
    assertThat(structure.getLoadRatingUnknownIndicator()).isEqualTo("Y");
  }

  @Test
  @DisplayName("needs a rating, a reason fitting its change, Other's words, and the schedule")
  void rules() {
    inspection(41L, "SUB", "ROUT");

    assertThat(refused(41L, new InspectionReviewRequest(null, null, null, null, 0, false,
        "LVL1", "PE", DAY)))
        .containsOnly(
            Map.entry("loadRating", "Current Load Rating is required."),
            Map.entry("nextRoutineDate", "Next Planned Inspection Date is required."),
            Map.entry("routineFrequencyYears",
                "Routine Inspection Frequency must be from 1 to 6 years."));
    assertThat(refused(41L, review(40L, null, null))).containsOnly(
        Map.entry("reasonCode", "Load Rating Reason is required."));
    // From no rating, 40 is an increase: DOWN does not fit, nor HIST ever.
    assertThat(refused(41L, review(40L, "DOWN", null))).containsOnly(
        Map.entry("reasonCode", "Load Rating Reason does not fit this change of load rating."));
    assertThat(refused(41L, review(40L, "HIST", null))).containsKey("reasonCode");
    assertThat(refused(41L, review(40L, "OTHR", " "))).containsOnly(
        Map.entry("reasonComment", "Load Rating Reason Comment is required for Other."));
    // Any reason's words are held to the column.
    assertThat(refused(41L, review(40L, "INSP", "x".repeat(4001)))).containsOnlyKeys(
        "reasonComment");

    service.review(41L, review(40L, "OTHR", "Re-rated"));
    assertThat(entityManager.createQuery(
        "SELECT r.reasonComment FROM StructureLoadRatingEntity r WHERE r.inspectionId = 41",
        String.class).getSingleResult()).isEqualTo("Re-rated");
  }

  @Test
  @DisplayName("needs the date, inspector and company the inspection may still lack")
  void needsTheInspection() {
    entityManager.persist(StructureInspectionEntity.builder().inspectionId(41L)
        .crossingStructureId(7L).strctreInspectionTypeCode("UNP").pengInspectionReqInd("N")
        .build());
    entityManager.flush();

    assertThat(refused(41L, review(40L, "INSP", null))).containsOnlyKeys(
        "inspectionDate", "inspectorName", "inspectorCompanyName");
  }

  @Test
  @DisplayName("is refused once Reviewed")
  void refusedOnceReviewed() {
    inspection(42L, "RVD", "ROUT");
    InspectionReviewRequest request = review(40L, "INSP", null);

    assertThatThrownBy(() -> service.review(42L, request))
        .isInstanceOf(InspectionLockedException.class);
  }

  @Test
  @DisplayName("adds a reviewer's row with their first review, named from their login")
  void addsTheReviewer() {
    inspection(41L, "SUB", "ROUT");
    when(loggedUser.getLoggedUserId()).thenReturn("IDIR\\NEWPENG");
    when(loggedUser.getLoggedUserFirstName()).thenReturn("Nia");
    when(loggedUser.getLoggedUserLastName()).thenReturn("Engineer");

    service.review(41L, review(40L, "INSP", null));

    long bound = found(StructureInspectionEntity.class, 41L).getInspectionReviewerId();
    assertThat(bound).isNotEqualTo(reviewerId);
    assertThat(entityManager.find(StructureInspectionReviewerEntity.class, bound))
        .satisfies(row -> {
          assertThat(row.getUserid()).isEqualTo("IDIR\\NEWPENG");
          assertThat(row.getFirstName()).isEqualTo("Nia");
          assertThat(row.getLastName()).isEqualTo("Engineer");
          assertThat(row.getActiveInd()).isEqualTo("Y");
          assertThat(row.getEntryUserid()).isEqualTo("IDIR\\NEWPENG");
          assertThat(row.getEntryTimestamp()).isNotNull();
        });
  }

  @Test
  @DisplayName("binds a reviewer's inactive row, active again — no second row")
  void reactivatesTheReviewer() {
    StructureInspectionReviewerEntity inactive = StructureInspectionReviewerEntity.builder()
        .userid("IDIR\\OLDPENG").firstName("Old").lastName("Eng").activeInd("N").build();
    entityManager.persist(inactive);
    inspection(41L, "SUB", "ROUT");
    when(loggedUser.getLoggedUserId()).thenReturn("IDIR\\OLDPENG");

    service.review(41L, review(40L, "INSP", null));

    assertThat(found(StructureInspectionEntity.class, 41L).getInspectionReviewerId())
        .isEqualTo(inactive.getInspectionReviewerId());
    assertThat(entityManager.find(StructureInspectionReviewerEntity.class,
        inactive.getInspectionReviewerId()).getActiveInd()).isEqualTo("Y");
    assertThat(entityManager.createQuery("SELECT COUNT(r) FROM StructureInspectionReviewerEntity r",
        Long.class).getSingleResult()).isEqualTo(2L);
  }

  @Test
  @DisplayName("names a new reviewer from the login, IDIR's display name, or the user ID")
  void names() {
    assertThat(InspectionReviewService.names("Nia", "Engineer", "Engineer, Nia WLRS:EX",
        "IDIR\\NIA")).containsExactly("Nia", "Engineer");
    assertThat(InspectionReviewService.names("", null, "Engineer, Nia WLRS:EX", "IDIR\\NIA"))
        .containsExactly("Nia", "Engineer");
    assertThat(InspectionReviewService.names(null, null, "Nia Engineer", "BCEID\\NIA"))
        .containsExactly("Nia Engineer", "Nia Engineer");
    assertThat(InspectionReviewService.names(null, null, null, "IDIR\\NIA"))
        .containsExactly("NIA", "NIA");
    assertThat(InspectionReviewService.names("é".repeat(40), "Eng", null, "IDIR\\NIA")[0])
        .hasSize(25);
  }

  @Test
  @DisplayName("saves the PEng Comments, at most 4000")
  void pengComment() {
    inspection(41L, "SUB", "ROUT");

    service.updatePengComment(41L, new InspectionCommentRequest(" Sound. "));
    verify(audit).afterCommit(41L);
    assertThat(found(StructureInspectionEntity.class, 41L).getPengComment()).isEqualTo("Sound.");
    InspectionCommentRequest tooLong = new InspectionCommentRequest("x".repeat(4001));
    assertThatThrownBy(() -> service.updatePengComment(41L, tooLong))
        .isInstanceOf(FieldValidationException.class);
  }
}
