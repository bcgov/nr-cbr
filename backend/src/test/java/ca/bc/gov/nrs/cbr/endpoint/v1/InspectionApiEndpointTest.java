package ca.bc.gov.nrs.cbr.endpoint.v1;

import static org.assertj.core.api.Assertions.assertThat;

import ca.bc.gov.nrs.cbr.security.CbrAuthorities;
import ca.bc.gov.nrs.cbr.struct.v1.InspectionSearchCriteria;
import jakarta.validation.Valid;
import java.lang.reflect.Method;
import java.util.Arrays;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;

/**
 * Pins the search contract and its gate.
 *
 * <p>The tests worth having are the ones that would otherwise fail silently: an unguarded endpoint
 * keeps working; criteria bound without {@code @Valid} turn a misformatted month into a filter that
 * is quietly dropped rather than a 400, widening the search instead of refusing it; and a delete
 * whose {@code @PreAuthorize} slipped to {@link CbrAuthorities#READ} would leave every reader able
 * to destroy inspections, with nothing failing and nothing to notice.
 *
 * <p>The contrast between the two gates is the point of testing them together — the same reasoning
 * {@link SiteApiEndpointTest} gives for its pair.
 */
class InspectionApiEndpointTest {

  private static Method searchInspections() {
    return method("searchInspections");
  }

  private static Method deleteInspection() {
    return method("deleteInspection");
  }

  private static Method method(String name) {
    return Arrays.stream(InspectionApiEndpoint.class.getDeclaredMethods())
        .filter(candidate -> candidate.getName().equals(name))
        .findFirst()
        .orElseThrow();
  }

  @Test
  @DisplayName("is GET /api/v1/inspections/search")
  void isMappedAsAGet() {
    assertThat(InspectionApiEndpoint.class.getAnnotation(RequestMapping.class).value())
        .containsExactly("/api/v1/inspections");
    assertThat(searchInspections().getAnnotation(GetMapping.class).value())
        .containsExactly("/search");
  }

  @Test
  @DisplayName("is gated on READ, the legacy /showInspectionSearch privilege")
  void requiresRead() {
    PreAuthorize preAuthorize = searchInspections().getAnnotation(PreAuthorize.class);

    assertThat(preAuthorize).isNotNull();
    assertThat(preAuthorize.value()).isEqualTo(CbrAuthorities.READ);
  }

  @Test
  @DisplayName("validates the criteria rather than letting a bad month through")
  void validatesTheCriteria() {
    // Without @Valid a misformatted month is not rejected — it falls out of the WHERE clause in
    // InspectionSearchSpecifications and the search runs wider than the user asked for.
    Method method = searchInspections();

    assertThat(method.getParameters()[0].getType()).isEqualTo(InspectionSearchCriteria.class);
    assertThat(method.getParameters()[0].getAnnotation(Valid.class))
        .as("criteria are bound without @Valid")
        .isNotNull();
  }

  @Test
  @DisplayName("the questions are GET /form for any reader; the save POST, Level 1 and up")
  void addInspectionIsMappedAndGated() {
    Method form = method("inspectionForm");
    Method create = method("createInspection");

    assertThat(form.getAnnotation(GetMapping.class).value()).containsExactly("/form");
    assertThat(create.getAnnotation(PostMapping.class).value()).isEmpty();
    // An inspection's page shows every question asked, to whoever may read it.
    assertThat(form.getAnnotation(PreAuthorize.class).value()).isEqualTo(CbrAuthorities.READ);
    assertThat(create.getAnnotation(PreAuthorize.class).value())
        .isEqualTo(CbrAuthorities.INSPECTION_WRITE);
  }

  @Test
  @DisplayName("one inspection is GET /{inspectionId}, for any reader")
  void getIsMappedAndGated() {
    Method get = method("getInspection");

    assertThat(get.getAnnotation(GetMapping.class).value()).containsExactly("/{inspectionId}");
    assertThat(get.getAnnotation(PreAuthorize.class).value()).isEqualTo(CbrAuthorities.READ);
  }

  @Test
  @DisplayName("its repairs and monitors: Level 1 adds and edits, Level 2 deletes")
  void followUpIsMappedAndGated() {
    for (String kind : new String[] {"Repair", "Monitor"}) {
      String path = "/{inspectionId}/" + kind.toLowerCase() + "s";
      String item = path + "/{" + kind.toLowerCase() + "Id}";
      Method add = method("add" + kind);
      Method update = method("update" + kind);
      Method delete = method("delete" + kind);

      assertThat(add.getAnnotation(PostMapping.class).value()).containsExactly(path);
      assertThat(update.getAnnotation(PutMapping.class).value()).containsExactly(item);
      assertThat(delete.getAnnotation(DeleteMapping.class).value()).containsExactly(item);
      assertThat(add.getAnnotation(PreAuthorize.class).value())
          .isEqualTo(CbrAuthorities.INSPECTION_WRITE);
      assertThat(update.getAnnotation(PreAuthorize.class).value())
          .isEqualTo(CbrAuthorities.INSPECTION_WRITE);
      assertThat(delete.getAnnotation(PreAuthorize.class).value())
          .isEqualTo(CbrAuthorities.DESTRUCTIVE);
    }
  }

  @Test
  @DisplayName("its documents: Level 1 adds, Level 2 deletes — legacy's, with no edit")
  void documentsAreMappedAndGated() {
    Method add = method("addDocument");
    Method delete = method("deleteDocument");

    assertThat(add.getAnnotation(PostMapping.class).value())
        .containsExactly("/{inspectionId}/documents");
    assertThat(delete.getAnnotation(DeleteMapping.class).value())
        .containsExactly("/{inspectionId}/documents/{fileId}");
    assertThat(add.getAnnotation(PreAuthorize.class).value())
        .isEqualTo(CbrAuthorities.CONTENT_EDIT);
    assertThat(delete.getAnnotation(PreAuthorize.class).value())
        .isEqualTo(CbrAuthorities.DESTRUCTIVE);
    assertThat(Arrays.stream(InspectionApiEndpoint.class.getDeclaredMethods())
        .map(Method::getName)).doesNotContain("updateDocument");
  }

  @Test
  @DisplayName("its hazards are PUT /{inspectionId}/hazards, Level 1 and up")
  void hazardsAreMappedAndGated() {
    Method update = method("updateHazards");

    assertThat(update.getAnnotation(PutMapping.class).value())
        .containsExactly("/{inspectionId}/hazards");
    assertThat(update.getAnnotation(PreAuthorize.class).value())
        .isEqualTo(CbrAuthorities.INSPECTION_WRITE);
  }

  @Test
  @DisplayName("its review is POST …/review, a reviewing P.Eng's; its PEng comments PUT "
      + "…/peng-comment, a P.Eng's")
  void reviewIsMappedAndGated() {
    Method review = method("reviewInspection");
    Method comment = method("updatePengComment");

    assertThat(review.getAnnotation(PostMapping.class).value())
        .containsExactly("/{inspectionId}/review");
    assertThat(comment.getAnnotation(PutMapping.class).value())
        .containsExactly("/{inspectionId}/peng-comment");
    assertThat(review.getAnnotation(PreAuthorize.class).value())
        .isEqualTo(CbrAuthorities.REVIEW);
    assertThat(comment.getAnnotation(PreAuthorize.class).value())
        .isEqualTo(CbrAuthorities.APPROVE);
  }

  @Test
  @DisplayName("its Inspection card is PUT /{inspectionId}, its comments PUT …/comment, Level 1")
  void editIsMappedAndGated() {
    Method update = method("updateInspection");
    Method comment = method("updateInspectionComment");
    Method condition = method("updateCondition");

    assertThat(update.getAnnotation(PutMapping.class).value()).containsExactly("/{inspectionId}");
    assertThat(comment.getAnnotation(PutMapping.class).value())
        .containsExactly("/{inspectionId}/comment");
    assertThat(update.getAnnotation(PreAuthorize.class).value())
        .isEqualTo(CbrAuthorities.INSPECTION_WRITE);
    assertThat(comment.getAnnotation(PreAuthorize.class).value())
        .isEqualTo(CbrAuthorities.INSPECTION_WRITE);
    assertThat(condition.getAnnotation(PutMapping.class).value())
        .containsExactly("/{inspectionId}/condition/{subsectionCode}");
    assertThat(condition.getAnnotation(PreAuthorize.class).value())
        .isEqualTo(CbrAuthorities.INSPECTION_WRITE);
  }

  @Test
  @DisplayName("delete is DELETE /api/v1/inspections/{inspectionId}")
  void deleteIsMapped() {
    assertThat(deleteInspection().getAnnotation(DeleteMapping.class).value())
        .containsExactly("/{inspectionId}");
  }

  @Test
  @DisplayName("delete (marking Deleted) is a P.Eng's: gated on APPROVE, not DESTRUCTIVE or READ")
  void deleteRequiresApprove() {
    // Deleted is final and takes the inspection out of every report. Only a P.Eng (or inspection
    // reviewer) marks it — not Level 2, which deleted Offline inspections before the Deleted
    // status, and not every role that can search.
    PreAuthorize preAuthorize = deleteInspection().getAnnotation(PreAuthorize.class);

    assertThat(preAuthorize).isNotNull();
    assertThat(preAuthorize.value()).isEqualTo(CbrAuthorities.APPROVE);
    assertThat(preAuthorize.value()).isNotEqualTo(CbrAuthorities.DESTRUCTIVE);
    assertThat(preAuthorize.value()).isNotEqualTo(CbrAuthorities.READ);
  }

  @Test
  @DisplayName("searching and deleting do not share a gate")
  void theTwoOperationsAreGatedDifferently() {
    // Legacy gates them on different privileges — /showInspectionSearch, which every reader holds,
    // and /deleteInspection, which two roles hold. Collapsing them to one gate in either direction
    // is a security change disguised as a tidy-up.
    assertThat(searchInspections().getAnnotation(PreAuthorize.class).value())
        .isNotEqualTo(deleteInspection().getAnnotation(PreAuthorize.class).value());
  }
}
