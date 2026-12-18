import { ChevronDown, ChevronUp } from '@carbon/icons-react';
import { Button } from '@carbon/react';
import { useState } from 'react';

import RoadNameCombo from '@/components/core/RoadNameCombo';
import {
  EmptyCell,
  FilterCheckbox,
  FullRow,
  HalfPair,
  SearchActions,
  SearchGrid,
} from '@/components/core/SearchCriteria';
import { searchFieldBuilders } from '@/components/core/SearchCriteria/fields';
import LocationRow from '@/components/core/SearchCriteria/LocationRow';
import MaintainerRow from '@/components/core/SearchCriteria/MaintainerRow';

import { HIDDEN_FIELDS, YEAR_RANGES, hiddenFilterCount } from './hiddenFilters';
import { criteriaErrors } from './validation';

import type { CodeOption, OrgUnitOption, StructureSearchCriteria as Criteria } from './types';
import type { AreaOption } from '@/types/configuration';
import type { FC, SubmitEventHandler } from 'react';

import { codeOptions } from '@/components/core/MultiCodeSelect/options';
import { PickFieldsContext } from '@/components/core/PickFields/context';
import { usePickFields } from '@/components/core/PickFields/usePickFields';
import { focusFirstError } from '@/components/core/SearchCriteria/focusFirstError';

export type CodeTables = {
  structureTypeClassCodes: CodeOption[];
  superstructureTypeCodes: CodeOption[];
  structureCurbTypeCodes: CodeOption[];
  culvertTypeCodes: CodeOption[];
  siteStatusCodes: CodeOption[];
  siteTypeCodes: CodeOption[];
  specialAccessCodes: CodeOption[];
  specialEquipmentCodes: CodeOption[];
  builtByCodes: CodeOption[];
  /** The Areas, each with its districts: the Area filter's choices, and what it narrows. */
  areas: AreaOption[];
  forestDistricts: OrgUnitOption[];
  managementAreas: OrgUnitOption[];
  businessAreas: OrgUnitOption[];
};

type Props = {
  criteria: Criteria;
  codeTables: CodeTables;
  /** Disables the selects while their contents are still unknown. */
  codeTablesLoading?: boolean;
  /** Management areas alone — the one list that reloads mid-form, when the district changes. */
  managementAreasLoading?: boolean;
  onChange: <K extends keyof Criteria>(field: K, value: Criteria[K]) => void;
  onSearch: () => void;
  onReset: () => void;
  /** Bumped on Reset, to remount the maintainer lookup — see the same prop on Site Search. */
  resetToken: number;
};

/** The location row's filters, by Structure search's names for them. */
const LOCATION_NAMES = {
  area: 'areaOrgUnit',
  district: 'orgUnit',
  management: 'managementOrgUnit',
  business: 'businessAreaOrgUnit',
} as const;

/**
 * The Structure Search criteria form.
 *
 * <p>Every criterion from the legacy `structure_search.jsp` except User Kilometres (see
 * `StructureSearchCriteria`), and the three maintainer boxes made one lookup plus a location, as on
 * Site Search. Laid out as the search pages' design has them (item 5 handoff): five rows always
 * shown, then Show more filters with the replacement years, the rarer lists and three yes/no
 * filters.
 */
const StructureSearchCriteriaForm: FC<Props> = ({
  criteria,
  codeTables,
  codeTablesLoading = false,
  managementAreasLoading = false,
  onChange,
  onSearch,
  onReset,
  resetToken,
}) => {
  const errors = criteriaErrors(criteria);
  const hasErrors = Object.keys(errors).length > 0;
  const [moreOpen, setMoreOpen] = useState(false);
  const picks = usePickFields();
  const hiddenCount = hiddenFilterCount(criteria);

  const submit: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    // The messages sit beside their boxes; the backend refuses the same values with a 400. Focus
    // goes to the first field in error, the hidden area opening first when that field is in it.
    // A road or maintainer typed and not picked stops it too, with its own message; both are in
    // the rows always shown.
    const picked = picks.check();
    if (hasErrors || !picked) {
      const visibleError =
        !picked || Object.keys(errors).some((field) => !HIDDEN_FIELDS.has(field));
      if (!visibleError) setMoreOpen(true);
      focusFirstError(event.currentTarget);
      return;
    }
    onSearch();
  };

  const { text, codeSelect, multiSelect } = searchFieldBuilders({
    prefix: 'structure-search',
    criteria,
    errors,
    onChange,
    codeTablesLoading,
  });

  /**
   * A year range behind Show more filters. Its name is too long for half a column, so it is the
   * group's legend, with "From" / "To" on the inputs and the format as their helper.
   */
  const yearRange = (range: (typeof YEAR_RANGES)[number], legend: string) => (
    <fieldset className="search-criteria__year">
      <legend className="cds--label">{legend}</legend>
      <HalfPair range smallLabels>
        {text(range[0], 'From', 4, { inputMode: 'numeric', helperText: 'yyyy' })}
        {text(range[1], 'To', 4, { inputMode: 'numeric', helperText: 'yyyy' })}
      </HalfPair>
    </fieldset>
  );

  const checkbox = (
    field: 'downrated' | 'portableStructure' | 'incomplete' | 'includeArchived',
    labelText: string,
    inputLine = false,
  ) => (
    <FilterCheckbox
      id={`structure-search-${field}`}
      labelText={labelText}
      checked={criteria[field]}
      onChange={(checked) => onChange(field, checked)}
      inputLine={inputLine}
    />
  );

  const filtersWithValues = `${hiddenCount} ${hiddenCount === 1 ? 'filter with a value' : 'filters with values'}`;

  return (
    <PickFieldsContext.Provider value={picks.value}>
      <form
        onSubmit={submit}
        data-testid="structure-search-form"
        className="structure-search__form"
      >
        <SearchGrid>
          {/* Row 1 */}
          <HalfPair>
            {text('structureName', 'Structure #', 20)}
            {text('siteId', 'Site #', 14)}
          </HalfPair>
          {multiSelect('siteStatusCode', 'Site status', codeOptions(codeTables.siteStatusCodes))}
          {codeSelect('siteTypeCode', 'Site type', codeTables.siteTypeCodes)}
          {/* Unticked by default, which leaves archived structures out — legacy's rule. */}
          {checkbox('includeArchived', 'Include archived structures', true)}

          {/* Row 2: the location */}
          <LocationRow
            prefix="structure-search"
            names={LOCATION_NAMES}
            criteria={criteria}
            onChange={onChange}
            codeTables={codeTables}
            codeTablesLoading={codeTablesLoading}
            managementAreasLoading={managementAreasLoading}
            businessIsNull
          />

          {/* Row 3 */}
          <RoadNameCombo
            key={resetToken}
            id="structure-search-forestServiceRoad"
            titleText="Forest service road"
            size="sm"
            value={criteria.forestServiceRoad}
            onChange={(roadName) => onChange('forestServiceRoad', roadName)}
          />
          <HalfPair>
            {text('forestFileId', 'Project file ID#', 10)}
            {text('roadSectionId', 'Br.', 30)}
          </HalfPair>
          <HalfPair range>
            {text('kiloStart', 'Kilometres from', 9, { inputMode: 'decimal' })}
            {text('kiloEnd', 'Kilometres to', 9, { inputMode: 'decimal' })}
          </HalfPair>
          {text('crossingName', 'Crossing name', 20)}

          {/* Row 4: the maintainer. A typed name alone does not search here: it asks for a pick. */}
          <MaintainerRow
            prefix="structure-search"
            clientNumber={criteria.clientNumber}
            clientLocationCode={criteria.clientLocationCode}
            maintainerLabel={criteria.maintainerLabel}
            searchByName={false}
            resetToken={resetToken}
            onChange={onChange}
          />
          <EmptyCell />

          {/* Row 5: the structure */}
          {multiSelect(
            'structureTypeClassCode',
            'Type/class',
            codeOptions(codeTables.structureTypeClassCodes),
          )}
          {multiSelect(
            'superstructureTypeCode',
            'Superstructure type',
            codeOptions(codeTables.superstructureTypeCodes),
          )}
          {multiSelect('culvertTypeCode', 'Culvert type', codeOptions(codeTables.culvertTypeCodes))}
          <EmptyCell />

          <FullRow>
            <Button
              kind="ghost"
              size="sm"
              type="button"
              renderIcon={moreOpen ? ChevronUp : ChevronDown}
              aria-expanded={moreOpen}
              // The number's meaning, said in words: "Show more filters, 2 filters with values".
              aria-label={
                !moreOpen && hiddenCount > 0 ? `Show more filters, ${filtersWithValues}` : undefined
              }
              onClick={() => setMoreOpen((open) => !open)}
              data-testid="structure-search-more"
            >
              {moreOpen
                ? 'Hide more filters'
                : hiddenCount > 0
                  ? `Show more filters (${hiddenCount})`
                  : 'Show more filters'}
            </Button>
          </FullRow>

          {moreOpen && (
            <>
              {/* Legacy's "Replacement Date" fieldset, and the year installed */}
              {yearRange(YEAR_RANGES[0], 'Year superstructure installed')}
              {yearRange(YEAR_RANGES[1], 'Estimated load restriction')}
              {yearRange(YEAR_RANGES[2], 'Estimated replacement')}
              {yearRange(YEAR_RANGES[3], 'Estimated closure')}

              {codeSelect('structureCurbTypeCode', 'Curb type', codeTables.structureCurbTypeCodes)}
              {codeSelect(
                'specialEquipmentCode',
                'Special equipment requirements',
                codeTables.specialEquipmentCodes,
              )}
              {multiSelect(
                'specialAccessCode',
                'Special access requirements',
                codeOptions(codeTables.specialAccessCodes),
              )}
              {codeSelect('builtByCode', 'Built for', codeTables.builtByCodes)}

              {checkbox('downrated', 'Downrated structure')}
              {checkbox('portableStructure', 'Portable structure')}
              {checkbox('incomplete', 'Incomplete data')}
              <EmptyCell />
            </>
          )}

          <SearchActions
            idPrefix="structure-search"
            onClear={() => {
              picks.reset();
              onReset();
            }}
          />
        </SearchGrid>
      </form>
    </PickFieldsContext.Provider>
  );
};

export default StructureSearchCriteriaForm;
