package ca.bc.gov.nrs.cbr.endpoint.v1;

import static org.assertj.core.api.Assertions.assertThat;

import ca.bc.gov.nrs.cbr.security.CbrAuthorities;
import ca.bc.gov.nrs.cbr.struct.v1.StructureArchiveRequest;
import ca.bc.gov.nrs.cbr.struct.v1.StructureSearchCriteria;
import ca.bc.gov.nrs.cbr.struct.v1.StructureSortColumn;
import jakarta.validation.Valid;
import java.lang.annotation.Annotation;
import java.lang.reflect.Method;
import java.lang.reflect.Parameter;
import java.lang.reflect.Type;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;

/** The structure endpoints' paths and gates — the contract a refactor must not change. */
class StructureApiEndpointTest {

  private static Method searchStructures() {
    return method("searchStructures");
  }

  private static Method method(String name) {
    return Arrays.stream(StructureApiEndpoint.class.getDeclaredMethods())
        .filter(candidate -> candidate.getName().equals(name))
        .findFirst()
        .orElseThrow();
  }

  @Test
  @DisplayName("search is GET /api/v1/structures/search")
  void searchIsMapped() {
    assertThat(StructureApiEndpoint.class.getAnnotation(RequestMapping.class).value())
        .containsExactly("/api/v1/structures");
    assertThat(searchStructures().getAnnotation(GetMapping.class).value())
        .containsExactly("/search");
  }

  @Test
  @DisplayName("search is gated on READ — legacy's /showStructureSearch")
  void searchRequiresRead() {
    assertThat(searchStructures().getAnnotation(PreAuthorize.class).value())
        .isEqualTo(CbrAuthorities.READ);
  }

  @Test
  @DisplayName("search takes the criteria as one bound object, then the paging and the sort")
  void searchBindsCriteriaAsAnObject() {
    assertThat(searchStructures().getParameterTypes()).containsExactly(
        StructureSearchCriteria.class, int.class, int.class, List.class, List.class);
    assertThat(searchStructures().getGenericParameterTypes()).extracting(Type::getTypeName)
        .endsWith("java.util.List<" + StructureSortColumn.class.getName() + ">",
            "java.util.List<" + Sort.Direction.class.getName() + ">");
  }

  @Test
  @DisplayName("Add Structure is POST /api/v1/structures, gated on DESTRUCTIVE (Level 2)")
  void createStructureIsMappedAndGated() {
    Method create = method("createStructure");
    assertThat(create.getAnnotation(PostMapping.class).value()).isEmpty();
    assertThat(create.getAnnotation(PreAuthorize.class).value())
        .isEqualTo(CbrAuthorities.DESTRUCTIVE);
  }

  @Test
  @DisplayName("site preview is GET /site-preview, gated on READ")
  void sitePreviewIsMappedAndGated() {
    Method preview = method("previewSite");
    assertThat(preview.getAnnotation(GetMapping.class).value()).containsExactly("/site-preview");
    assertThat(preview.getAnnotation(PreAuthorize.class).value()).isEqualTo(CbrAuthorities.READ);
  }

  @Test
  @DisplayName("name suggestions are GET /name-suggestions, gated on READ")
  void nameSuggestionsAreMappedAndGated() {
    Method suggest = method("suggestNames");
    assertThat(suggest.getAnnotation(GetMapping.class).value())
        .containsExactly("/name-suggestions");
    assertThat(suggest.getAnnotation(PreAuthorize.class).value()).isEqualTo(CbrAuthorities.READ);
  }

  @Test
  @DisplayName("archive is PUT /api/v1/structures/archive")
  void archiveIsMapped() {
    assertThat(method("archiveStructures").getAnnotation(PutMapping.class).value())
        .containsExactly("/archive");
  }

  @Test
  @DisplayName("archive is gated on DESTRUCTIVE — legacy's /archiveStructure, Level 2")
  void archiveRequiresDestructive() {
    assertThat(method("archiveStructures").getAnnotation(PreAuthorize.class).value())
        .isEqualTo(CbrAuthorities.DESTRUCTIVE);
  }

  @Test
  @DisplayName("archive validates its body, so an empty selection is a 400")
  void archiveValidatesItsBody() {
    Parameter body = method("archiveStructures").getParameters()[0];
    assertThat(body.getType()).isEqualTo(StructureArchiveRequest.class);
    assertThat(body.isAnnotationPresent(Valid.class)).isTrue();
    assertThat(body.isAnnotationPresent(RequestBody.class)).isTrue();
  }

  @Test
  @DisplayName("repair responsibility is PUT /repair-responsibility, gated on CONTENT_EDIT")
  void repairResponsibilityIsMappedAndGated() {
    Method update = method("updateRepairResponsibility");
    assertThat(update.getAnnotation(PutMapping.class).value())
        .containsExactly("/repair-responsibility");
    // Legacy's /updateRepairResponsibility: Level 1 and up, wider than Archive and Delete.
    assertThat(update.getAnnotation(PreAuthorize.class).value())
        .isEqualTo(CbrAuthorities.CONTENT_EDIT);
    assertThat(update.getParameters()[0].isAnnotationPresent(Valid.class)).isTrue();
  }

  /** Each endpoint of one structure: its method, verb, path and gate. */
  static Stream<Arguments> structureEndpoints() {
    return Stream.of(
        Arguments.of("deleteStructure", "DELETE", "/{structureId}", CbrAuthorities.DESTRUCTIVE),
        Arguments.of("getStructure", "GET", "/{structureId}", CbrAuthorities.READ),
        Arguments.of("getSpansAndPiers", "GET", "/{structureId}/spans-and-piers",
            CbrAuthorities.READ),
        Arguments.of("updateInformation", "PUT", "/{structureId}/information",
            CbrAuthorities.CONTENT_EDIT),
        Arguments.of("updateStructureDetails", "PUT", "/{structureId}/structure-details",
            CbrAuthorities.DESTRUCTIVE),
        Arguments.of("updateBridgeDetails", "PUT", "/{structureId}/bridge-details",
            CbrAuthorities.DESTRUCTIVE),
        Arguments.of("updateCulvertDetails", "PUT", "/{structureId}/culvert-details",
            CbrAuthorities.DESTRUCTIVE),
        Arguments.of("updateLoadRatingDetails", "PUT", "/{structureId}/load-rating-details",
            CbrAuthorities.CONTENT_EDIT),
        Arguments.of("updateReplacementDetails", "PUT", "/{structureId}/replacement-details",
            CbrAuthorities.APPROVE),
        Arguments.of("createLoadRating", "POST", "/{structureId}/load-ratings",
            CbrAuthorities.APPROVE),
        Arguments.of("updateLoadRating", "PUT", "/{structureId}/load-ratings/{loadRatingId}",
            CbrAuthorities.APPROVE),
        Arguments.of("deleteLoadRating", "DELETE", "/{structureId}/load-ratings/{loadRatingId}",
            CbrAuthorities.APPROVE),
        Arguments.of("createReplacement", "POST", "/{structureId}/replacements",
            CbrAuthorities.APPROVE),
        Arguments.of("deleteReplacement", "DELETE", "/{structureId}/replacements/{replacedId}",
            CbrAuthorities.APPROVE),
        Arguments.of("createSpan", "POST", "/{structureId}/spans", CbrAuthorities.DESTRUCTIVE),
        Arguments.of("updateSpan", "PUT", "/{structureId}/spans/{spanId}",
            CbrAuthorities.DESTRUCTIVE),
        Arguments.of("deleteSpan", "DELETE", "/{structureId}/spans/{spanId}",
            CbrAuthorities.DESTRUCTIVE),
        Arguments.of("createPier", "POST", "/{structureId}/piers", CbrAuthorities.DESTRUCTIVE),
        Arguments.of("updatePier", "PUT", "/{structureId}/piers/{pierId}",
            CbrAuthorities.DESTRUCTIVE),
        Arguments.of("deletePier", "DELETE", "/{structureId}/piers/{pierId}",
            CbrAuthorities.DESTRUCTIVE),
        Arguments.of("getDocuments", "GET", "/{structureId}/documents", CbrAuthorities.READ),
        Arguments.of("getDocumentFile", "GET", "/{structureId}/documents/{fileId}/file",
            CbrAuthorities.READ),
        Arguments.of("getDocumentFolders", "GET", "/{structureId}/documents/folders",
            CbrAuthorities.READ),
        Arguments.of("getDocumentFolderFiles", "GET",
            "/{structureId}/documents/folders/{folder}/files", CbrAuthorities.READ),
        Arguments.of("getDocumentThumbnail", "GET", "/{structureId}/documents/{fileId}/thumbnail",
            CbrAuthorities.READ),
        Arguments.of("addDocument", "POST", "/{structureId}/documents",
            CbrAuthorities.DESTRUCTIVE),
        Arguments.of("updateDocument", "PUT", "/{structureId}/documents/{fileId}",
            CbrAuthorities.CONTENT_EDIT),
        Arguments.of("deleteDocument", "DELETE", "/{structureId}/documents/{fileId}",
            CbrAuthorities.DESTRUCTIVE),
        Arguments.of("getInspectionSchedule", "GET", "/{structureId}/inspection-schedule",
            CbrAuthorities.READ),
        Arguments.of("getInspections", "GET", "/{structureId}/inspections", CbrAuthorities.READ),
        Arguments.of("updateInspectionSchedule", "PUT", "/{structureId}/inspection-schedule",
            CbrAuthorities.CONTENT_EDIT),
        Arguments.of("addCloseProximityInspection", "POST",
            "/{structureId}/close-proximity-inspections", CbrAuthorities.APPROVE),
        Arguments.of("addComment", "POST", "/{structureId}/comments",
            CbrAuthorities.CONTENT_EDIT),
        Arguments.of("addPlannedInspectionComment", "POST",
            "/{structureId}/planned-inspection-comments", CbrAuthorities.DESTRUCTIVE),
        Arguments.of("updateComment", "PUT", "/{structureId}/comments/{commentId}",
            CbrAuthorities.CONTENT_EDIT),
        Arguments.of("getRepairs", "GET", "/{structureId}/repairs", CbrAuthorities.READ),
        Arguments.of("getRepairTypes", "GET", "/{structureId}/repair-types",
            CbrAuthorities.READ),
        Arguments.of("updateRepair", "PUT", "/{structureId}/repairs/{repairId}",
            CbrAuthorities.CONTENT_EDIT),
        Arguments.of("deleteRepair", "DELETE", "/{structureId}/repairs/{repairId}",
            CbrAuthorities.DESTRUCTIVE),
        Arguments.of("getMonitors", "GET", "/{structureId}/monitors", CbrAuthorities.READ),
        Arguments.of("createMonitor", "POST", "/{structureId}/monitors",
            CbrAuthorities.CONTENT_EDIT),
        Arguments.of("updateMonitor", "PUT", "/{structureId}/monitors/{monitorId}",
            CbrAuthorities.CONTENT_EDIT),
        Arguments.of("deleteMonitor", "DELETE", "/{structureId}/monitors/{monitorId}",
            CbrAuthorities.DESTRUCTIVE));
  }

  @ParameterizedTest(name = "{0} is {1} {2}")
  @MethodSource("structureEndpoints")
  @DisplayName("each endpoint of one structure is mapped and gated: read on READ, add and edit on "
      + "CONTENT_EDIT (Level 1), delete on DESTRUCTIVE (Level 2)")
  void structureEndpointIsMappedAndGated(String name, String verb, String path, String gate) {
    Method endpoint = method(name);
    assertThat(mapping(endpoint, verb)).containsExactly(path);
    assertThat(endpoint.getAnnotation(PreAuthorize.class).value()).isEqualTo(gate);
  }

  /** The paths of the endpoint's mapping for the verb, or none when it is mapped to another. */
  private static String[] mapping(Method endpoint, String verb) {
    Annotation found = switch (verb) {
      case "GET" -> endpoint.getAnnotation(GetMapping.class);
      case "POST" -> endpoint.getAnnotation(PostMapping.class);
      case "PUT" -> endpoint.getAnnotation(PutMapping.class);
      case "DELETE" -> endpoint.getAnnotation(DeleteMapping.class);
      default -> throw new IllegalArgumentException(verb);
    };
    return switch (found) {
      case GetMapping get -> get.value();
      case PostMapping post -> post.value();
      case PutMapping put -> put.value();
      case DeleteMapping delete -> delete.value();
      case null, default -> new String[0];
    };
  }
}
