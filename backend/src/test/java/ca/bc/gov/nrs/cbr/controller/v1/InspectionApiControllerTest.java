package ca.bc.gov.nrs.cbr.controller.v1;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.cbr.service.v1.InspectionCreateService;
import ca.bc.gov.nrs.cbr.service.v1.InspectionDetailService;
import ca.bc.gov.nrs.cbr.service.v1.InspectionEditService;
import ca.bc.gov.nrs.cbr.service.v1.InspectionsConductedDetailService;
import ca.bc.gov.nrs.cbr.service.v1.InspectionReviewService;
import ca.bc.gov.nrs.cbr.service.v1.InspectionFollowUpService;
import ca.bc.gov.nrs.cbr.service.v1.InspectionFormService;
import ca.bc.gov.nrs.cbr.service.v1.InspectionSearchService;
import ca.bc.gov.nrs.cbr.service.v1.InspectionService;
import ca.bc.gov.nrs.cbr.struct.v1.HeaderSort;
import ca.bc.gov.nrs.cbr.struct.v1.InspectionSearchCriteria;
import ca.bc.gov.nrs.cbr.struct.v1.InspectionSortColumn;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;

/**
 * That each operation reaches its own service, and that deleting answers 204.
 *
 * <p>Two services behind one controller is where a delegation slip lives: both halves compile
 * against either service, and a delete routed through the search service would fail as a 500 rather
 * than as anything a reader of the code would notice.
 */
class InspectionApiControllerTest {

  private final InspectionSearchService searchService = mock(InspectionSearchService.class);
  private final InspectionService inspectionService = mock(InspectionService.class);
  private final InspectionFormService formService = mock(InspectionFormService.class);
  private final InspectionCreateService createService = mock(InspectionCreateService.class);
  private final InspectionDetailService detailService = mock(InspectionDetailService.class);
  private final InspectionFollowUpService followUpService = mock(InspectionFollowUpService.class);
  private final InspectionEditService editService = mock(InspectionEditService.class);
  private final InspectionReviewService reviewService = mock(InspectionReviewService.class);
  private final InspectionsConductedDetailService reports =
      mock(InspectionsConductedDetailService.class);
  private final InspectionApiController controller = new InspectionApiController(
      searchService, inspectionService, formService, createService, detailService,
      followUpService, editService, reviewService, reports);

  @Test
  @DisplayName("the whole record reaches the edit service, the report is a PDF shown inline")
  void recordAndReport() {
    assertThat(controller.saveRecord(42L, null).getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);
    verify(editService).saveRecord(42L, null);
    org.mockito.Mockito.when(reports.inspectionPdf(org.mockito.ArgumentMatchers.eq(42L),
        org.mockito.ArgumentMatchers.anyString())).thenReturn(new byte[] {1});
    var report = controller.getInspectionReport(42L);
    assertThat(report.getHeaders().getContentType())
        .isEqualTo(org.springframework.http.MediaType.APPLICATION_PDF);
    assertThat(report.getHeaders().getContentDisposition().isInline()).isTrue();
    verify(detailService).findById(42L);
  }

  @Test
  @DisplayName("the review and the PEng comments reach the review service: 204")
  void reviewDelegates() {
    assertThat(controller.reviewInspection(42L, null).getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);
    assertThat(controller.updatePengComment(42L, null).getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);
    verify(reviewService).review(42L, null);
    verify(reviewService).updatePengComment(42L, null);
  }

  @Test
  @DisplayName("saving the Inspection card and its comments reaches the edit service: 204")
  void editDelegates() {
    assertThat(controller.updateInspection(42L, null).getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);
    assertThat(controller.updateInspectionComment(42L, null).getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);
    verify(editService).update(42L, null);
    verify(editService).updateComment(42L, null);
    assertThat(controller.updateCondition(42L, "DECK", null).getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);
    verify(editService).updateCondition(42L, "DECK", null);
  }

  @Test
  @DisplayName("saving the hazards reaches the edit service: 204")
  void hazardsDelegate() {
    assertThat(controller.updateHazards(42L, null).getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);
    verify(editService).updateHazards(42L, null);
  }

  @Test
  @DisplayName("the inspection's repairs and monitors reach the follow-up service")
  void followUpDelegates() {
    assertThat(controller.addRepair(42L, null).getStatusCode()).isEqualTo(HttpStatus.CREATED);
    assertThat(controller.updateRepair(42L, 5L, null).getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);
    assertThat(controller.deleteRepair(42L, 5L).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
    assertThat(controller.addMonitor(42L, null).getStatusCode()).isEqualTo(HttpStatus.CREATED);
    assertThat(controller.updateMonitor(42L, 6L, null).getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);
    assertThat(controller.deleteMonitor(42L, 6L).getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);

    when(followUpService.addDocument(42L, null, null)).thenReturn("9");
    var added = controller.addDocument(42L, null, null);
    assertThat(added.getStatusCode()).isEqualTo(HttpStatus.CREATED);
    assertThat(added.getBody().id()).isEqualTo("9");
    assertThat(controller.deleteDocument(42L, 9L).getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);

    verify(followUpService).addRepair(42L, null);
    verify(followUpService).deleteDocument(42L, 9L);
    verify(followUpService).deleteRepair(42L, 5L);
    verify(followUpService).deleteMonitor(42L, 6L);
  }

  @Test
  @DisplayName("reading an inspection reaches the detail service")
  void getDelegates() {
    controller.getInspection(42L);

    verify(detailService).findById(42L);
  }

  @Test
  @DisplayName("deleting answers 204 with no body, because nothing is left to return")
  void deleteAnswersNoContent() {
    assertThat(controller.deleteInspection(42L).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
    assertThat(controller.deleteInspection(42L).getBody()).isNull();
  }

  @Test
  @DisplayName("deleting reaches the inspection service, not the search service")
  void deleteDelegates() {
    controller.deleteInspection(42L);

    verify(inspectionService).delete(42L);
    verifyNoInteractions(searchService);
  }

  @Test
  @DisplayName("searching reaches the search service, not the inspection service")
  void searchDelegates() {
    InspectionSearchCriteria criteria = InspectionSearchCriteria.builder().siteId("S").build();

    // Two columns, one direction: the second's is ascending.
    controller.searchInspections(criteria, 2, 50,
        List.of(InspectionSortColumn.STATUS, InspectionSortColumn.SITE_ID),
        List.of(Sort.Direction.DESC));

    verify(searchService).search(criteria, 2, 50, List.of(
        new HeaderSort<>(InspectionSortColumn.STATUS, Sort.Direction.DESC),
        new HeaderSort<>(InspectionSortColumn.SITE_ID, Sort.Direction.ASC)));
    verifyNoInteractions(inspectionService);
  }
}
