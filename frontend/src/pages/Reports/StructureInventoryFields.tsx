import RoadNameCombo from '@/components/core/RoadNameCombo';

import {
  areaGroup,
  portableStatus,
  replacementGroup,
  roadFields,
  specialAccess,
  type CommonCodeTables,
  type CriteriaFields,
} from './criteriaGroups';
import MaintainerFields from './MaintainerFields';

import type { StructureInventorySummaryCriteria } from './StructureInventorySummary/types';
import type { FC } from 'react';

import {
  useCulvertMaterialCodes,
  useCulvertTypeCodes,
  useDeckTypeCodes,
  useStructureTypeClassCodes,
  useSuperstructureTypeCodes,
} from '@/hooks/useConfiguration';

type Props = {
  /** The prefix of the boxes' ids — the report's. */
  id: string;
  fields: CriteriaFields<StructureInventorySummaryCriteria>;
  criteria: StructureInventorySummaryCriteria;
  onChange: <K extends keyof StructureInventorySummaryCriteria>(
    field: K,
    value: StructureInventorySummaryCriteria[K],
  ) => void;
  codeTables: CommonCodeTables;
  /** The code tables, or the district's management areas, still loading. */
  loading: boolean;
};

/**
 * The Structure Inventory reports' criteria — the Summary's and the Detailed's alike — laid out
 * in the reports' four-column grid a row to a group, as the business laid them out (2026-12-01):
 * where the structure is held; its road; who maintains it, with Incomplete Data? and Capital Road;
 * its site; the structure and its bridge; its culvert; then the years, in a row of their own.
 * Downrated Structure? is off both forms.
 */
const StructureInventoryFields: FC<Props> = ({
  id,
  fields,
  criteria,
  onChange,
  codeTables,
  loading,
}) => {
  const structureTypeClassCodes = useStructureTypeClassCodes();
  const superstructureTypeCodes = useSuperstructureTypeCodes();
  const deckTypeCodes = useDeckTypeCodes();
  const culvertTypeCodes = useCulvertTypeCodes();
  const culvertMaterialCodes = useCulvertMaterialCodes();

  return (
    <>
      {/* Where the structure is held */}
      {areaGroup(fields, codeTables, {
        criteria,
        loading,
      })}

      {/* Its road — a pick list of LRMOPS's names, matched exactly, as on the other reports */}
      <div className="report-criteria__row-start">
        <RoadNameCombo
          id={`${id}-forestServiceRoad`}
          value={criteria.forestServiceRoad}
          onChange={(roadName) => onChange('forestServiceRoad', roadName)}
        />
      </div>
      {roadFields(fields)}
      {fields.range('kiloStart', 'kiloEnd', 'Kilometres', 'kilometres')}

      {/* Who maintains it, and the two switches */}
      <MaintainerFields
        id={id}
        className="report-criteria__row-start"
        clientNumber={criteria.clientNumber}
        clientLocationCode={criteria.clientLocationCode}
        maintainerLabel={criteria.maintainerLabel}
        onChange={onChange}
      />
      <div className="report-criteria__toggles">
        {fields.toggle('incomplete', 'Incomplete Data?')}
        {fields.toggle('capitalRoad', 'Capital Road')}
      </div>

      {/* Its site */}
      <div className="report-criteria__row-start">
        {fields.codeMultiSelect(
          'siteStatusCode',
          'Site Status',
          'Any status',
          codeTables.siteStatusCodes,
        )}
      </div>
      {fields.codeSelect('siteTypeCode', 'Site Type', 'Any site type', codeTables.siteTypeCodes)}
      {specialAccess(fields, codeTables)}

      {/* The structure and its bridge */}
      <div className="report-criteria__row-start">
        {fields.codeMultiSelect(
          'structureTypeClassCode',
          'Type/Class',
          'Any type/class',
          structureTypeClassCodes.data ?? [],
        )}
      </div>
      {fields.codeMultiSelect(
        'superstructureTypeCode',
        'Superstructure Type',
        'Any superstructure type',
        superstructureTypeCodes.data ?? [],
      )}
      {fields.codeMultiSelect(
        'deckTypeCode',
        'Deck Type',
        'Any deck type',
        deckTypeCodes.data ?? [],
      )}
      {portableStatus(fields, codeTables)}

      {/* Its culvert */}
      {fields.codeMultiSelect(
        'culvertTypeCode',
        'Culvert Type',
        'Any culvert type',
        culvertTypeCodes.data ?? [],
      )}
      {fields.codeMultiSelect(
        'culvertMaterialCode',
        'Culvert Material',
        'Any culvert material',
        culvertMaterialCodes.data ?? [],
      )}
      {fields.range('openingWidthMin', 'openingWidthMax', 'Opening Width (mm)', 'millimetres')}

      {/* The years */}
      <div className="report-criteria__row-start">
        {fields.range('yearBuiltStart', 'yearBuiltEnd', 'Year Superstructure Installed', 'year')}
      </div>
      {replacementGroup(fields)}
      {fields.range('closureYearStart', 'closureYearEnd', 'Estimated Closure', 'year')}
    </>
  );
};

export default StructureInventoryFields;
