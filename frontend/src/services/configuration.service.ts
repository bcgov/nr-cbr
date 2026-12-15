import type { CancelablePromise } from '@/config/api/CancelablePromise';
import type {
  AreaOption,
  AttachmentTypeCodes,
  BridgeCodes,
  CodeOption,
  CulvertCodes,
  InspectionReviewerOption,
  LoadRatingCodes,
  OrgUnitOption,
} from '@/types/configuration';

import { HttpClient, type APIConfig } from '@/config/api/types';

/** One recreation project, as `/v1/configuration/recreation-project-name` answers. */
export type RecreationProjectResponse = {
  forestFileId: string;
  /** Null when the file names no project — the ordinary state while one is being typed. */
  projectName: string | null;
};

/**
 * Reference-data client for the dropdown lookups, backed by `/api/v1/configuration/*`.
 *
 * <p>Each list is its own request rather than one bundle: they are cached independently, and only
 * management areas takes a parameter — bundling would re-fetch the other nine every time a district
 * changed.
 */
export class ConfigurationService extends HttpClient {
  constructor(readonly config: APIConfig) {
    super(config);
  }

  /**
   * Site statuses, in the order the dropdown should show them.
   *
   * <p>The order is `CROSSING_SITE_STATUS_XREF.DISPLAY_ORDER` and is deliberately not alphabetical,
   * so callers must not sort the result.
   */
  getSiteStatusCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/site-status-codes',
    });
  }

  /** Structure inspection statuses, by description. */
  getStructureInspectionStatusCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/structure-inspection-status-codes',
    });
  }

  /** Special access requirements, by description. */
  getSpecialAccessCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/special-access-codes',
    });
  }

  /** Site types, by description. */
  getSiteTypeCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/site-type-codes',
    });
  }

  /**
   * Structure types and classes, in the order the dropdown should show them.
   *
   * <p>The order is `STRUCTURE_TYPE_CLASS_XREF.DISPLAY_ORDER` and is deliberately not alphabetical,
   * so callers must not sort the result.
   *
   * <p>Retired codes are left out, which the other code lists on the same form do not do — that is
   * legacy's behaviour, not a rule to generalise. See the backend repository.
   */
  getStructureTypeClassCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/structure-type-class-codes',
    });
  }

  /** Superstructure types, by description. A Structure Search filter on the bridge record. */
  getSuperstructureTypeCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/superstructure-type-codes',
    });
  }

  /** Bridge curb types, by description. */
  getStructureCurbTypeCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/structure-curb-type-codes',
    });
  }

  /** Engineered culvert types, by description. A filter on the culvert record. */
  getCulvertTypeCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/culvert-type-codes',
    });
  }

  /** Deck types, expired ones included. A Structure Inventory – Summary filter. */
  getDeckTypeCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/deck-type-codes',
    });
  }

  /** Culvert materials, expired ones included. A Structure Inventory – Summary filter. */
  getCulvertMaterialCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/culvert-material-codes',
    });
  }

  /** Portable superstructure statuses, by description. A Structure Inventory report filter. */
  getPortableSuperstructureStatusCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/portable-superstructure-status-codes',
    });
  }

  /** Special equipment requirements, by description. */
  getSpecialEquipmentCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/special-equipment-codes',
    });
  }

  /** Monitoring statuses, by description. */
  getMonitoringStatusCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/monitoring-status-codes',
    });
  }

  /** Monitoring frequencies, by description. */
  getMonitorFrequencyCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/monitor-frequency-codes',
    });
  }

  /** Repair statuses, current ones by description. */
  getRepairStatusCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/repair-status-codes',
    });
  }

  /** Repair classes, current ones by description — the Repairs Summary's Structural Safety. */
  getRepairClassCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/repair-class-codes',
    });
  }

  /** Repair priorities, current ones. */
  getRepairPriorityCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/repair-priority-codes',
    });
  }

  /** Repair groups, current ones by code — the checkboxes that narrow the Repair Type list. */
  getRepairGroupCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/repair-group-codes',
    });
  }

  /** Load Rating Details' lists: posting signs, design vehicles, reasons. */
  getLoadRatingCodes(): CancelablePromise<LoadRatingCodes> {
    return this.doRequest<LoadRatingCodes>(this.config, {
      method: 'GET',
      url: '/v1/configuration/load-rating-codes',
    });
  }

  /** The Culvert card's four lists, current codes only, by description. */
  getCulvertCodes(): CancelablePromise<CulvertCodes> {
    return this.doRequest<CulvertCodes>(this.config, {
      method: 'GET',
      url: '/v1/configuration/culvert-codes',
    });
  }

  /** The Bridge card's five lists, current codes only, by description. */
  getBridgeCodes(): CancelablePromise<BridgeCodes> {
    return this.doRequest<BridgeCodes>(this.config, {
      method: 'GET',
      url: '/v1/configuration/bridge-codes',
    });
  }

  /** Built For, current values by description — the Details tab's Structure card. */
  getBuiltByCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/built-by-codes',
    });
  }

  /** Built For, expired values included, by description — the Built For filter on Structure Search. */
  getAllBuiltByCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/built-by-codes/all',
    });
  }

  /** Structure sources, current ones by description — the Details tab's Structure card. */
  getStructureSourceCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/structure-source-codes',
    });
  }

  /** Pier types, current ones by description — the pier dialog's Type select. */
  getPierTypeCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/pier-type-codes',
    });
  }

  /** A document or photo's types: Photo views and Document types, current ones, in order. */
  getFileAttachmentTypeCodes(): CancelablePromise<AttachmentTypeCodes> {
    return this.doRequest<AttachmentTypeCodes>(this.config, {
      method: 'GET',
      url: '/v1/configuration/file-attachment-type-codes',
    });
  }

  /** The file extensions a document may have, upper case, e.g. `JPG` — the upload panel's. */
  getDocumentExtensions(): CancelablePromise<string[]> {
    return this.doRequest<string[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/document-extensions',
    });
  }

  /** Inspection types, by description. Retired codes are included. */
  getInspectionTypeCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/inspection-type-codes',
    });
  }

  /**
   * Inspection Search's Reviewed By list: everyone holding `CBR_INSPECTION_REVIEWER`, read from CSS,
   * by last name. Empty when the backend cannot reach CSS.
   */
  getInspectionReviewers(): CancelablePromise<InspectionReviewerOption[]> {
    return this.doRequest<InspectionReviewerOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/inspection-reviewers',
    });
  }

  /**
   * Inspection report statuses, by description.
   *
   * <p>Includes `OFL` and the expired `ACC`, both of which a form that *sets* a status must not
   * offer. This list is for searching.
   */
  getInspectionReportStatusCodes(): CancelablePromise<CodeOption[]> {
    return this.doRequest<CodeOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/inspection-report-status-codes',
    });
  }

  /**
   * The BCTS business areas, by name.
   *
   * <p>Unlike management areas this takes no parameter: a business area is BC Timber Sales' own
   * geography rather than a subdivision of a forest district, and a site can carry one of each.
   */
  getBusinessAreas(): CancelablePromise<OrgUnitOption[]> {
    return this.doRequest<OrgUnitOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/business-areas',
    });
  }

  /** The Areas, by name, each with its current forest districts — the reports' Area select. */
  getAreas(): CancelablePromise<AreaOption[]> {
    return this.doRequest<AreaOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/areas',
    });
  }

  /** The current forest districts, by name. */
  getForestDistricts(): CancelablePromise<OrgUnitOption[]> {
    return this.doRequest<OrgUnitOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/forest-districts',
    });
  }

  /**
   * The management areas within one forest district, by name.
   *
   * <p>A CBR management area is a *former* district that now rolls up into the selected one, so this
   * list is meaningless without a district and the parameter is required. Asking for a district with
   * no former districts is a normal, empty answer.
   */
  /**
   * The recreation districts a project file belongs to.
   *
   * <p>Empty until a file is given — an unfiltered list would be every recreation district in the
   * province, none of which the file may belong to.
   */
  getRecreationDistricts(forestFileId: string): CancelablePromise<OrgUnitOption[]> {
    return this.doRequest<OrgUnitOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/recreation-districts',
      query: { forestFileId },
    });
  }

  /**
   * The name of the recreation project a file id names.
   *
   * <p>Always 200. A file that names no project answers with a null `projectName` rather than a
   * 404: a recreation file id is typed by hand, so a half-typed one is the ordinary state of the
   * field rather than a failure.
   */
  getRecreationProjectName(forestFileId: string): CancelablePromise<RecreationProjectResponse> {
    return this.doRequest<RecreationProjectResponse>(this.config, {
      method: 'GET',
      url: '/v1/configuration/recreation-project-name',
      query: { forestFileId },
    });
  }

  getManagementAreas(forestDistrictOrgUnitNo: string): CancelablePromise<OrgUnitOption[]> {
    return this.doRequest<OrgUnitOption[]>(this.config, {
      method: 'GET',
      url: '/v1/configuration/management-areas',
      query: { forestDistrictOrgUnitNo },
    });
  }
}
