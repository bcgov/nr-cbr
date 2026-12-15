package ca.bc.gov.nrs.cbr.service.v1;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.cbr.configuration.DocumentTypes;
import ca.bc.gov.nrs.cbr.model.v1.AbutmentCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.BuiltByCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.CbrOrgUnitEntity;
import ca.bc.gov.nrs.cbr.model.v1.CrossingSiteStatusCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.CrossingSiteTypeCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.DeckTypeCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.EngineeredClvrtMaterialCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.EngineeredCulvertTypeCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.FileAttachmentTypeCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.InspectionReportStatusCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.MonitorFrequencyCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.MonitoringStatusCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.PierTypeCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.PrtbleSuperstructureStsCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.RecreationProjectEntity;
import ca.bc.gov.nrs.cbr.model.v1.RepairPriorityCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.RepairStatusCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.RunningSurfaceCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.SpecialAccessRequirementCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.SpecialEquipmentRequirementCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.StrctreInspectionTypeCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureCurbTypeCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureInspectionStatusCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureRepairClassCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureRepairGroupCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureSourceCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.StructureTypeClassCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.SuperstructureTypeCodeEntity;
import ca.bc.gov.nrs.cbr.repository.v1.AbutmentCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.BuiltByCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.CbrOrgUnitRepository;
import ca.bc.gov.nrs.cbr.repository.v1.CrossingSiteStatusCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.CrossingSiteTypeCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.DeckTypeCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.EngineeredClvrtMaterialCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.EngineeredCulvertTypeCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.FileAttachmentTypeCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.InspectionReportStatusCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.MonitorFrequencyCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.MonitoringStatusCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.PierTypeCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.PrtbleSuperstructureStsCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.RecreationProjectRepository;
import ca.bc.gov.nrs.cbr.repository.v1.RepairPriorityCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.RepairStatusCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.RunningSurfaceCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.SpecialAccessRequirementCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.SpecialEquipmentRequirementCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StrctreInspectionTypeCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureCurbTypeCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureInspectionStatusCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureRepairClassCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureRepairGroupCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureSourceCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureTypeClassCodeRepository;
import ca.bc.gov.nrs.cbr.repository.v1.SuperstructureTypeCodeRepository;
import ca.bc.gov.nrs.cbr.struct.v1.BridgeCodesResponse;
import ca.bc.gov.nrs.cbr.struct.v1.AttachmentTypeCodesResponse;
import ca.bc.gov.nrs.cbr.struct.v1.CodeOptionResponse;
import ca.bc.gov.nrs.cbr.struct.v1.AreaResponse;
import ca.bc.gov.nrs.cbr.struct.v1.OrgUnitResponse;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Each lookup reads its own table and maps it to the right two fields.
 *
 * <p>Ten methods that each fetch a list and map it are exactly where a copy-paste slip lives: every
 * one returns the same type, so calling the wrong repository or reading the wrong getter compiles
 * and returns a plausible list. Each stub below carries a value that identifies where it came from,
 * which is what makes such a mix-up visible.
 */
class ConfigurationServiceTest {

  private final CrossingSiteStatusCodeRepository siteStatusCodes =
      mock(CrossingSiteStatusCodeRepository.class);
  private final StructureInspectionStatusCodeRepository inspectionStatusCodes =
      mock(StructureInspectionStatusCodeRepository.class);
  private final SpecialAccessRequirementCodeRepository specialAccessCodes =
      mock(SpecialAccessRequirementCodeRepository.class);
  private final CrossingSiteTypeCodeRepository siteTypeCodes =
      mock(CrossingSiteTypeCodeRepository.class);
  private final StructureTypeClassCodeRepository structureTypeClassCodes =
      mock(StructureTypeClassCodeRepository.class);
  private final StrctreInspectionTypeCodeRepository inspectionTypeCodes =
      mock(StrctreInspectionTypeCodeRepository.class);
  private final InspectionReportStatusCodeRepository inspectionReportStatusCodes =
      mock(InspectionReportStatusCodeRepository.class);
  private final CbrOrgUnitRepository orgUnits = mock(CbrOrgUnitRepository.class);
  private final RecreationProjectRepository recreationProjects =
      mock(RecreationProjectRepository.class);
  private final SuperstructureTypeCodeRepository superstructureTypes =
      mock(SuperstructureTypeCodeRepository.class);
  private final StructureCurbTypeCodeRepository curbTypes =
      mock(StructureCurbTypeCodeRepository.class);
  private final EngineeredCulvertTypeCodeRepository culvertTypes =
      mock(EngineeredCulvertTypeCodeRepository.class);
  private final SpecialEquipmentRequirementCodeRepository specialEquipment =
      mock(SpecialEquipmentRequirementCodeRepository.class);
  private final MonitoringStatusCodeRepository monitoringStatuses =
      mock(MonitoringStatusCodeRepository.class);
  private final MonitorFrequencyCodeRepository monitorFrequencies =
      mock(MonitorFrequencyCodeRepository.class);
  private final RepairStatusCodeRepository repairStatuses = mock(RepairStatusCodeRepository.class);
  private final RepairPriorityCodeRepository repairPriorities =
      mock(RepairPriorityCodeRepository.class);
  private final StructureRepairGroupCodeRepository repairGroups =
      mock(StructureRepairGroupCodeRepository.class);
  private final FileAttachmentTypeCodeRepository attachmentTypes =
      mock(FileAttachmentTypeCodeRepository.class);
  private final DocumentTypes documentTypes = new DocumentTypes("pdf, JPG");
  private final PierTypeCodeRepository pierTypes = mock(PierTypeCodeRepository.class);
  private final BuiltByCodeRepository builtBy = mock(BuiltByCodeRepository.class);
  private final StructureSourceCodeRepository sources = mock(StructureSourceCodeRepository.class);
  private final DeckTypeCodeRepository deckTypes = mock(DeckTypeCodeRepository.class);
  private final RunningSurfaceCodeRepository surfaces = mock(RunningSurfaceCodeRepository.class);
  private final AbutmentCodeRepository abutments = mock(AbutmentCodeRepository.class);
  private final EngineeredClvrtMaterialCodeRepository culvertMaterials =
      mock(EngineeredClvrtMaterialCodeRepository.class);
  private final PrtbleSuperstructureStsCodeRepository portableStatuses =
      mock(PrtbleSuperstructureStsCodeRepository.class);
  private final StructureRepairClassCodeRepository repairClasses =
      mock(StructureRepairClassCodeRepository.class);

  private final ConfigurationService service = new ConfigurationService(
      siteStatusCodes,
      inspectionStatusCodes,
      specialAccessCodes,
      siteTypeCodes,
      structureTypeClassCodes,
      inspectionTypeCodes,
      inspectionReportStatusCodes,
      orgUnits,
      recreationProjects,
      superstructureTypes,
      curbTypes,
      culvertTypes,
      specialEquipment,
      monitoringStatuses,
      monitorFrequencies,
      repairStatuses,
      repairPriorities,
      repairGroups,
      new AttachmentTypeLists(attachmentTypes),
      documentTypes,
      pierTypes,
      builtBy,
      sources,
      deckTypes,
      surfaces,
      abutments,
      culvertMaterials,
      portableStatuses,
      repairClasses);

  private static CbrOrgUnitEntity orgUnit(long orgUnitNo, String code, String name) {
    return CbrOrgUnitEntity.builder()
        .orgUnitNo(orgUnitNo).orgUnitCode(code).orgUnitName(name).build();
  }

  @Test
  @DisplayName("each code list is read from its own table and mapped to code + description")
  void eachCodeListComesFromItsOwnTable() {
    when(siteStatusCodes.findAllInDisplayOrder()).thenReturn(List.of(
        CrossingSiteStatusCodeEntity.builder()
            .crossingSiteStatusCode("ST").description("from the status table").build()));
    when(inspectionStatusCodes.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        StructureInspectionStatusCodeEntity.builder()
            .structureInspectionStatusCode("IN").description("from the inspection table").build()));
    when(specialAccessCodes.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        SpecialAccessRequirementCodeEntity.builder()
            .specialAccessRequirementCode("AC").description("from the access table").build()));
    when(siteTypeCodes.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        CrossingSiteTypeCodeEntity.builder()
            .crossingSiteTypeCode("TY").description("from the type table").build()));
    when(structureTypeClassCodes.findAllCurrentInDisplayOrder()).thenReturn(List.of(
        StructureTypeClassCodeEntity.builder()
            .structureTypeClassCode("TC").description("from the type class table").build()));
    when(inspectionTypeCodes.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        StrctreInspectionTypeCodeEntity.builder()
            .strctreInspectionTypeCode("IT").description("from the inspection type table").build()));
    when(inspectionReportStatusCodes.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        InspectionReportStatusCodeEntity.builder()
            .inspectionReportStatusCode("RS").description("from the report status table").build()));

    when(superstructureTypes.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        SuperstructureTypeCodeEntity.builder()
            .superstructureTypeCode("SS").description("from the superstructure table").build()));
    when(curbTypes.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        StructureCurbTypeCodeEntity.builder()
            .structureCurbTypeCode("CB").description("from the curb table").build()));
    when(culvertTypes.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        EngineeredCulvertTypeCodeEntity.builder()
            .engineeredCulvertTypeCode("CV").description("from the culvert table").build()));
    when(specialEquipment.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        SpecialEquipmentRequirementCodeEntity.builder()
            .specialEquipmentRequirementCode("EQ")
            .description("from the equipment table").build()));

    assertThat(service.getSiteStatusCodes())
        .containsExactly(new CodeOptionResponse("ST", "from the status table"));
    assertThat(service.getStructureInspectionStatusCodes())
        .containsExactly(new CodeOptionResponse("IN", "from the inspection table"));
    assertThat(service.getSpecialAccessCodes())
        .containsExactly(new CodeOptionResponse("AC", "from the access table"));
    assertThat(service.getSiteTypeCodes())
        .containsExactly(new CodeOptionResponse("TY", "from the type table"));
    assertThat(service.getStructureTypeClassCodes())
        .containsExactly(new CodeOptionResponse("TC", "from the type class table"));
    assertThat(service.getInspectionTypeCodes())
        .containsExactly(new CodeOptionResponse("IT", "from the inspection type table"));
    assertThat(service.getInspectionReportStatusCodes())
        .containsExactly(new CodeOptionResponse("RS", "from the report status table"));
    assertThat(service.getSuperstructureTypeCodes())
        .containsExactly(new CodeOptionResponse("SS", "from the superstructure table"));
    assertThat(service.getStructureCurbTypeCodes())
        .containsExactly(new CodeOptionResponse("CB", "from the curb table"));
    assertThat(service.getCulvertTypeCodes())
        .containsExactly(new CodeOptionResponse("CV", "from the culvert table"));
    assertThat(service.getSpecialEquipmentCodes())
        .containsExactly(new CodeOptionResponse("EQ", "from the equipment table"));
  }

  @Test
  @DisplayName("reads every deck type, culvert material and portable status for the report filters")
  void reportFilterListsReadEveryCode() {
    // The whole table, not the current codes the Details tab's selects read: these filter a report,
    // and structures recorded years ago still carry codes that have since expired.
    when(deckTypes.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        DeckTypeCodeEntity.builder().deckTypeCode("DK").description("from the deck table").build()));
    when(culvertMaterials.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        EngineeredClvrtMaterialCodeEntity.builder()
            .engineeredClvrtMaterialCode("MT").description("from the material table").build()));
    when(portableStatuses.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        PrtbleSuperstructureStsCodeEntity.builder()
            .prtbleSuperstructureStsCode("S").description("from the portable table").build()));

    assertThat(service.getDeckTypeCodes())
        .containsExactly(new CodeOptionResponse("DK", "from the deck table"));
    assertThat(service.getCulvertMaterialCodes())
        .containsExactly(new CodeOptionResponse("MT", "from the material table"));
    assertThat(service.getPortableSuperstructureStatusCodes())
        .containsExactly(new CodeOptionResponse("S", "from the portable table"));
    verify(deckTypes, never()).findAllCurrent();
    verify(culvertMaterials, never()).findAllCurrent();
  }

  @Test
  @DisplayName("keeps the order the query returned rather than sorting again")
  void preservesQueryOrder() {
    // Site statuses come back in CROSSING_SITE_STATUS_XREF.DISPLAY_ORDER, which is deliberate and
    // is not alphabetical. Re-sorting here — even incidentally, by collecting into a set — would
    // throw away the only reason that table exists.
    when(siteStatusCodes.findAllInDisplayOrder()).thenReturn(List.of(
        CrossingSiteStatusCodeEntity.builder().crossingSiteStatusCode("Z").description("Zed")
            .build(),
        CrossingSiteStatusCodeEntity.builder().crossingSiteStatusCode("A").description("Ay")
            .build()));

    assertThat(service.getSiteStatusCodes())
        .extracting(CodeOptionResponse::code)
        .containsExactly("Z", "A");
  }

  @Test
  @DisplayName("renders an org unit's number as text, because it is a <select> value")
  void mapsOrgUnits() {
    when(orgUnits.findForestDistricts())
        .thenReturn(List.of(orgUnit(1809L, "DCK", "Chilliwack Natural Resource District")));

    assertThat(service.getForestDistricts())
        .containsExactly(
            new OrgUnitResponse("1809", "DCK", "Chilliwack Natural Resource District"));
  }

  @Test
  @DisplayName("business areas and forest districts read different branches of the same view")
  void businessAreasAreNotDistricts() {
    // Both are OrgUnitResponse over CBR_ORG_UNIT, so calling the wrong repository method compiles
    // and returns a list that looks right. The branch is the only thing telling them apart.
    when(orgUnits.findForestDistricts())
        .thenReturn(List.of(orgUnit(1809L, "DCK", "a district")));
    when(orgUnits.findBusinessAreas())
        .thenReturn(List.of(orgUnit(1833L, "TCC", "a business area")));

    assertThat(service.getForestDistricts())
        .containsExactly(new OrgUnitResponse("1809", "DCK", "a district"));
    assertThat(service.getBusinessAreas())
        .containsExactly(new OrgUnitResponse("1833", "TCC", "a business area"));
  }

  @Test
  @DisplayName("lists the Areas by name, each with the current districts that roll up into it")
  void areasCarryTheirDistricts() {
    when(orgUnits.findAreas()).thenReturn(List.of(
        orgUnit(1834L, "ASI", "Southern Interior"), orgUnit(1835L, "ACO", "Coast")));
    when(orgUnits.findForestDistricts()).thenReturn(List.of(
        district(9L, 1834L), district(21L, 1834L), district(1809L, null)));

    // Coast has no current district here: an empty list, not a missing Area. A district whose
    // region the view does not map is in no Area, as in legacy.
    assertThat(service.getAreas()).containsExactly(
        new AreaResponse("1834", "ASI", "Southern Interior", List.of("9", "21")),
        new AreaResponse("1835", "ACO", "Coast", List.of()));
  }

  private static CbrOrgUnitEntity district(long orgUnitNo, Long areaNo) {
    return CbrOrgUnitEntity.builder().orgUnitNo(orgUnitNo).orgUnitCode("D" + orgUnitNo)
        .orgUnitName("District " + orgUnitNo).rollupAreaNo(areaNo).build();
  }

  @Test
  @DisplayName("business areas take no district — they are not a subdivision of one")
  void businessAreasAreUnscoped() {
    when(orgUnits.findBusinessAreas()).thenReturn(List.of());

    assertThat(service.getBusinessAreas()).isEmpty();

    verify(orgUnits).findBusinessAreas();
    verify(orgUnits, never()).findManagementAreas(anyLong());
  }

  @Test
  @DisplayName("scopes management areas to the district that was asked for")
  void passesTheDistrictThrough() {
    when(orgUnits.findManagementAreas(1812L))
        .thenReturn(List.of(orgUnit(21L, "DKA", "Thompson Rivers")));

    assertThat(service.getManagementAreas("1812"))
        .containsExactly(new OrgUnitResponse("21", "DKA", "Thompson Rivers"));
    verify(orgUnits).findManagementAreas(1812L);
  }

  @Test
  @DisplayName("several districts, comma-separated: their areas together, district by district")
  void listsTheAreasOfSeveralDistricts() {
    // Forest District is a multi-select (UAT pick list, 2026-11): Management Area lists the areas
    // of every district ticked. A non-number among them is skipped, not an error.
    when(orgUnits.findManagementAreas(1812L))
        .thenReturn(List.of(orgUnit(21L, "DKA", "Thompson Rivers")));
    when(orgUnits.findManagementAreas(18L))
        .thenReturn(List.of(orgUnit(26L, "DRV", "Robson Valley")));

    assertThat(service.getManagementAreas("1812, x,18"))
        .containsExactly(
            new OrgUnitResponse("21", "DKA", "Thompson Rivers"),
            new OrgUnitResponse("26", "DRV", "Robson Valley"));
  }

  @Test
  @DisplayName("a missing or malformed district is an empty list, not an error")
  void toleratesAnUnusableDistrict() {
    // Legacy's own answer: SiteSearchAction catches the NumberFormatException from `new Long(...)`
    // and forwards an empty list. The value arrives as form text, so a malformed one means the
    // dropdown was never populated — not that anything failed.
    assertThat(service.getManagementAreas(null)).isEmpty();
    assertThat(service.getManagementAreas("")).isEmpty();
    assertThat(service.getManagementAreas("   ")).isEmpty();
    assertThat(service.getManagementAreas("not-a-number")).isEmpty();

    // And it does not reach the database to find that out.
    verifyNoInteractions(orgUnits);
  }

  @Test
  @DisplayName("accepts a district number with surrounding whitespace")
  void trimsTheDistrict() {
    when(orgUnits.findManagementAreas(1809L)).thenReturn(List.of());

    assertThat(service.getManagementAreas(" 1809 ")).isEmpty();

    verify(orgUnits).findManagementAreas(1809L);
  }

  @Test
  @DisplayName("an empty table is an empty list")
  void toleratesNoRows() {
    when(siteTypeCodes.findAllByOrderByDescriptionAsc()).thenReturn(List.of());

    assertThat(service.getSiteTypeCodes()).isEmpty();
  }

  @Test
  @DisplayName("answers the recreation project's name for a file that has one")
  void findsARecreationProjectName() {
    // What a recreation site shows where a crossing shows its Forest Service Road.
    when(recreationProjects.findById("R00123"))
        .thenReturn(Optional.of(RecreationProjectEntity.builder()
            .forestFileId("R00123").projectName("Bowron Lake").build()));

    assertThat(service.getRecreationProjectName("R00123").projectName()).isEqualTo("Bowron Lake");
  }

  @Test
  @DisplayName("answers a null name for a file that names no project, rather than failing")
  void toleratesAnUnknownRecreationProject() {
    // A recreation file id is typed by hand, so a half-typed one is the ordinary state of the
    // field. Legacy's DAO returns "" from an empty result set for the same reason.
    when(recreationProjects.findById("NOPE")).thenReturn(Optional.empty());

    assertThat(service.getRecreationProjectName("NOPE").projectName()).isNull();
  }

  @Test
  @DisplayName("asks nothing of the database for a blank file id")
  void doesNotLookUpABlankFileId() {
    assertThat(service.getRecreationProjectName("   ").projectName()).isNull();

    verify(recreationProjects, never()).findById(any());
  }

  @Test
  @DisplayName("caches each org-unit list under its own name")
  void cachesUnderDistinctNames() {
    // Guards a slip that is invisible at runtime: `getRecreationDistricts` was inserted above
    // `getManagementAreas` and took its `@Cacheable("managementAreas")` with it, leaving the
    // management areas uncached and the recreation districts filed under the wrong name. Both
    // methods take one String, so nothing failed — the cache was just wrong.
    assertThat(cacheNameOf("getManagementAreas")).isEqualTo("managementAreas");
    assertThat(cacheNameOf("getRecreationDistricts")).isEqualTo("recreationDistricts");
    assertThat(cacheNameOf("getRecreationProjectName")).isEqualTo("recreationProjectNames");
  }

  private static String cacheNameOf(String method) {
    return java.util.Arrays.stream(ConfigurationService.class.getDeclaredMethods())
        .filter(m -> m.getName().equals(method))
        .map(m -> m.getAnnotation(org.springframework.cache.annotation.Cacheable.class))
        .filter(java.util.Objects::nonNull)
        .findFirst()
        .map(c -> c.value()[0])
        .orElse(null);
  }

  @Test
  @DisplayName("lists the monitoring statuses and frequencies by description, code and words")
  void monitoringCodes() {
    when(monitoringStatuses.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        MonitoringStatusCodeEntity.builder().monitoringStatusCode("REQ").description("Required")
            .build()));
    when(monitorFrequencies.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        MonitorFrequencyCodeEntity.builder().monitorFrequencyCode("ANN").description("Annually")
            .build()));

    assertThat(service.getMonitoringStatusCodes())
        .containsExactly(new CodeOptionResponse("REQ", "Required"));
    assertThat(service.getMonitorFrequencyCodes())
        .containsExactly(new CodeOptionResponse("ANN", "Annually"));
  }

  @Test
  @DisplayName("lists the repair statuses, priorities and groups the dialog offers")
  void repairCodes() {
    when(repairStatuses.findAllCurrent()).thenReturn(List.of(
        RepairStatusCodeEntity.builder().repairStatusCode("COM").description("Completed")
            .build()));
    when(repairPriorities.findAllCurrent()).thenReturn(List.of(
        RepairPriorityCodeEntity.builder().repairPriorityCode("H").description("High").build()));
    when(repairGroups.findAllCurrent()).thenReturn(List.of(
        StructureRepairGroupCodeEntity.builder().structureRepairGroupCode("APPR")
            .description("Approach").build()));

    assertThat(service.getRepairStatusCodes())
        .containsExactly(new CodeOptionResponse("COM", "Completed"));
    assertThat(service.getRepairPriorityCodes())
        .containsExactly(new CodeOptionResponse("H", "High"));
    assertThat(service.getRepairGroupCodes())
        .containsExactly(new CodeOptionResponse("APPR", "Approach"));
  }

  @Test
  @DisplayName("lists the repair classes the Repairs Summary's Structural Safety offers")
  void repairClassCodes() {
    when(repairClasses.findAllCurrent()).thenReturn(List.of(
        StructureRepairClassCodeEntity.builder().structureRepairClassCode("S")
            .description("Structural").build()));

    assertThat(service.getRepairClassCodes())
        .containsExactly(new CodeOptionResponse("S", "Structural"));
  }

  @Test
  @DisplayName("lists the document types and the extensions a document may have")
  void documentCodes() {
    // Alphabetical, as the table hands them over, and one code no list names.
    when(attachmentTypes.findAllCurrent()).thenReturn(List.of(
        FileAttachmentTypeCodeEntity.builder().fileAttachmentTypeCode("ARB")
            .description("Approach from Right Bank").build(),
        FileAttachmentTypeCodeEntity.builder().fileAttachmentTypeCode("ALB")
            .description("Approach from Left Bank").build(),
        FileAttachmentTypeCodeEntity.builder().fileAttachmentTypeCode("GAD")
            .description("General Arrangement Design").build(),
        FileAttachmentTypeCodeEntity.builder().fileAttachmentTypeCode("OTH").description("Other")
            .build(),
        FileAttachmentTypeCodeEntity.builder().fileAttachmentTypeCode("OLD").description("Old")
            .build()));

    assertThat(service.getFileAttachmentTypeCodes()).isEqualTo(new AttachmentTypeCodesResponse(
        List.of(new CodeOptionResponse("ALB", "Approach from Left Bank"),
            new CodeOptionResponse("ARB", "Approach from Right Bank")),
        List.of(new CodeOptionResponse("GAD", "General Arrangement Design"),
            new CodeOptionResponse("OTH", "Other"))));
    assertThat(service.getDocumentExtensions()).containsExactly("JPG", "PDF");
  }

  @Test
  @DisplayName("lists the current Built For values and sources the Structure card offers")
  void structureCardCodes() {
    when(builtBy.findAllCurrent()).thenReturn(List.of(
        BuiltByCodeEntity.builder().builtByCode("MOF").description("Ministry of Forests").build()));
    when(sources.findAllCurrent()).thenReturn(List.of(
        StructureSourceCodeEntity.builder().structureSourceCode("IR").description("Inventory")
            .build()));

    assertThat(service.getBuiltByCodes())
        .containsExactly(new CodeOptionResponse("MOF", "Ministry of Forests"));
    assertThat(service.getStructureSourceCodes())
        .containsExactly(new CodeOptionResponse("IR", "Inventory"));
  }

  @Test
  @DisplayName("lists every Built For value, expired ones too, for the Structure Search filter")
  void allBuiltByCodes() {
    when(builtBy.findAllByOrderByDescriptionAsc()).thenReturn(List.of(
        BuiltByCodeEntity.builder().builtByCode("OLD").description("Expired owner").build(),
        BuiltByCodeEntity.builder().builtByCode("MOF").description("Ministry of Forests").build()));

    assertThat(service.getAllBuiltByCodes()).containsExactly(
        new CodeOptionResponse("OLD", "Expired owner"),
        new CodeOptionResponse("MOF", "Ministry of Forests"));
  }

  @Test
  @DisplayName("lists the Bridge card's five code lists together, current codes only")
  void bridgeCodes() {
    when(superstructureTypes.findAllCurrent()).thenReturn(List.of(
        SuperstructureTypeCodeEntity.builder().superstructureTypeCode("STL").description("Steel")
            .build()));
    when(deckTypes.findAllCurrent()).thenReturn(List.of(
        DeckTypeCodeEntity.builder().deckTypeCode("TIM").description("Timber").build()));
    when(surfaces.findAllCurrent()).thenReturn(List.of(
        RunningSurfaceCodeEntity.builder().runningSurfaceCode("GRV").description("Gravel").build()));
    when(curbTypes.findAllCurrent()).thenReturn(List.of(
        StructureCurbTypeCodeEntity.builder().structureCurbTypeCode("TMB").description("Timber")
            .build()));
    when(abutments.findAllCurrent()).thenReturn(List.of(
        AbutmentCodeEntity.builder().abutmentCode("CON").description("Concrete").build()));

    BridgeCodesResponse codes = service.getBridgeCodes();

    assertThat(codes.superstructureTypes()).containsExactly(new CodeOptionResponse("STL", "Steel"));
    assertThat(codes.deckTypes()).containsExactly(new CodeOptionResponse("TIM", "Timber"));
    assertThat(codes.runningSurfaces()).containsExactly(new CodeOptionResponse("GRV", "Gravel"));
    assertThat(codes.curbTypes()).containsExactly(new CodeOptionResponse("TMB", "Timber"));
    assertThat(codes.abutments()).containsExactly(new CodeOptionResponse("CON", "Concrete"));
  }

  @Test
  @DisplayName("lists the current pier types the pier dialog offers")
  void pierTypeCodes() {
    when(pierTypes.findAllCurrent()).thenReturn(List.of(
        PierTypeCodeEntity.builder().pierTypeCode("CRIB").description("Timber crib").build()));

    assertThat(service.getPierTypeCodes())
        .containsExactly(new CodeOptionResponse("CRIB", "Timber crib"));
  }
}
