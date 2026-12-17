import { ChevronDown, ChevronUp } from '@carbon/icons-react';
import { Button, Select, SelectItem, TextInput } from '@carbon/react';
import { useState } from 'react';

import ClientCombo from '@/components/core/ClientCombo';
import MultiCodeSelect from '@/components/core/MultiCodeSelect';
import RoadNameCombo from '@/components/core/RoadNameCombo';
import {
  EmptyCell,
  FilterCheckbox,
  FullRow,
  HalfPair,
  SearchActions,
  SearchGrid,
  SpanTwo,
} from '@/components/core/SearchCriteria';

import { HIDDEN_FIELDS, YEAR_RANGES, hiddenFilterCount } from './hiddenFilters';
import { criteriaErrors } from './validation';

import type { CodeOption, OrgUnitOption, StructureSearchCriteria as Criteria } from './types';
import type { ClientSuggestion } from '@/types/client';
import type { AreaOption } from '@/types/configuration';
import type { FC, SubmitEventHandler } from 'react';

import {
  codeOptions,
  areaOptions,
  districtsInAreas,
  orgUnitOptions,
  type MultiCodeOption,
  type MultiFields,
  withIsNull,
} from '@/components/core/MultiCodeSelect/options';
import { PickFieldsContext } from '@/components/core/PickFields/context';
import { usePickFields } from '@/components/core/PickFields/usePickFields';
import { focusFirstError } from '@/components/core/SearchCriteria/focusFirstError';
import { useClientLocations } from '@/hooks/useClientSearch';
import { clientLabel, locationLabel } from '@/utils/clientSearch';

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

/** "PB - Permanent Bridge"; a missing half degrades to the other rather than "PB - undefined". */
const label = (code: string | null, description: string | null): string =>
  [code, description].filter(Boolean).join(' - ');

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

  const locations = useClientLocations(criteria.clientNumber);
  const noMaintainer = criteria.clientNumber === '';

  /** A maintainer was picked: it replaces any typed name, and clears the old location. */
  const selectMaintainer = (client: ClientSuggestion | null) => {
    onChange('clientNumber', client?.clientNumber ?? '');
    onChange('maintainerLabel', client ? clientLabel(client) : '');
    onChange('primaryUserName', '');
    onChange('clientLocationCode', '');
  };

  /**
   * Typed text that is not a pick: no maintainer to search on. The field says "Select a maintainer
   * from the list" and Search waits for a pick, as the handoff asks — unlike Site search, a name
   * alone does not search here.
   */
  const typeMaintainer = () => {
    onChange('primaryUserName', '');
    onChange('clientNumber', '');
    onChange('clientLocationCode', '');
    onChange('maintainerLabel', '');
  };

  /**
   * Areas picked: Forest district then offers only their districts, so a district outside them is
   * dropped — and Management area with it, as the page drops a removed district's areas.
   */
  const changeAreas = (picked: string[]) => {
    onChange('areaOrgUnit', picked);
    const within = new Set(
      districtsInAreas(codeTables.forestDistricts, codeTables.areas, picked).map(
        (district) => district.orgUnitNo,
      ),
    );
    const kept = criteria.orgUnit.filter((district) => within.has(district));
    if (kept.length !== criteria.orgUnit.length) onChange('orgUnit', kept);
  };

  const text = (
    field: keyof Criteria,
    labelText: string,
    maxLength: number,
    extra?: { inputMode?: 'decimal' | 'numeric'; helperText?: string },
  ) => (
    <TextInput
      id={`structure-search-${field}`}
      data-testid={`structure-search-${field}`}
      labelText={labelText}
      size="sm"
      maxLength={maxLength}
      value={String(criteria[field])}
      invalid={field in errors}
      invalidText={errors[field]}
      onChange={(event) => onChange(field, event.target.value as never)}
      {...extra}
    />
  );

  const codeSelect = (
    field: keyof Criteria,
    labelText: string,
    anyText: string,
    options: CodeOption[],
  ) => (
    <Select
      id={`structure-search-${field}`}
      data-testid={`structure-search-${field}`}
      labelText={labelText}
      size="sm"
      disabled={codeTablesLoading}
      value={String(criteria[field])}
      onChange={(event) => onChange(field, event.target.value as never)}
    >
      <SelectItem value="" text={anyText} />
      {options.map((option) => (
        <SelectItem
          key={option.code}
          value={option.code}
          text={label(option.code, option.description)}
        />
      ))}
    </Select>
  );

  /**
   * A filter that takes several values — the dropdowns highlighted in the UAT "CBR Pick list".
   * Nothing ticked is any. The long org-unit lists get a type-to-filter box.
   */
  const multiSelect = (
    field: MultiFields<Criteria>,
    labelText: string,
    anyText: string,
    options: readonly MultiCodeOption[],
    {
      filterable = false,
      disabled = codeTablesLoading,
      unavailable,
    }: { filterable?: boolean; disabled?: boolean; unavailable?: string } = {},
  ) => (
    <MultiCodeSelect
      id={`structure-search-${field}`}
      titleText={labelText}
      placeholder={anyText}
      options={options}
      selected={criteria[field]}
      onChange={(values) => onChange(field, values)}
      filterable={filterable}
      disabled={disabled}
      unavailable={unavailable}
      size="sm"
    />
  );

  /** The kilometre range: each input with its own full label, a "–" between them. */
  const kilometres = () => (
    <HalfPair range>
      {text('kiloStart', 'Kilometres from', 9, { inputMode: 'decimal' })}
      {text('kiloEnd', 'Kilometres to', 9, { inputMode: 'decimal' })}
    </HalfPair>
  );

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
          {multiSelect(
            'siteStatusCode',
            'Site status',
            'All',
            codeOptions(codeTables.siteStatusCodes),
          )}
          {codeSelect('siteTypeCode', 'Site type', 'All', codeTables.siteTypeCodes)}
          {/* Unticked by default, which leaves archived structures out — legacy's rule. */}
          {checkbox('includeArchived', 'Include archived structures', true)}

          {/* Row 2: the location. Area narrows Forest district to its districts. */}
          <MultiCodeSelect
            id="structure-search-areaOrgUnit"
            titleText="Area"
            placeholder="All"
            options={areaOptions(codeTables.areas)}
            selected={criteria.areaOrgUnit}
            onChange={changeAreas}
            disabled={codeTablesLoading}
            size="sm"
          />
          {multiSelect(
            'orgUnit',
            'Forest district',
            'All',
            orgUnitOptions(
              districtsInAreas(codeTables.forestDistricts, codeTables.areas, criteria.areaOrgUnit),
            ),
            { filterable: true },
          )}
          {multiSelect(
            'managementOrgUnit',
            'Management area',
            'All',
            orgUnitOptions(codeTables.managementAreas),
            {
              filterable: true,
              disabled: codeTablesLoading || managementAreasLoading,
              // Its list is the chosen districts' areas, so until one is chosen there is nothing in
              // it to filter on.
              unavailable:
                criteria.orgUnit.length === 0 ? 'Select a forest district first' : undefined,
            },
          )}
          {multiSelect(
            'businessAreaOrgUnit',
            'BCTS business area',
            'All',
            // "Is null" first: structures held by no business area (UAT pick list).
            withIsNull(orgUnitOptions(codeTables.businessAreas)),
            { filterable: true },
          )}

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
          {kilometres()}
          {text('crossingName', 'Crossing name', 20)}

          {/* Row 4 */}
          <SpanTwo>
            <ClientCombo
              key={resetToken}
              id="structure-search-maintainer"
              titleText="Designated maintainer"
              size="sm"
              selectedLabel={criteria.maintainerLabel}
              onSelect={selectMaintainer}
              onTermChange={typeMaintainer}
            />
          </SpanTwo>
          <Select
            id="structure-search-clientLocationCode"
            data-testid="structure-search-clientLocationCode"
            labelText="Maintainer location"
            size="sm"
            // Until a maintainer is picked there are no locations to choose from: unavailable, and
            // saying why, rather than disabled.
            className={noMaintainer ? 'search-criteria__unavailable' : undefined}
            readOnly={noMaintainer}
            aria-disabled={noMaintainer || undefined}
            helperText={noMaintainer ? 'Select a designated maintainer first' : undefined}
            disabled={!noMaintainer && locations.isFetching}
            value={criteria.clientLocationCode}
            onChange={(event) => onChange('clientLocationCode', event.target.value)}
          >
            <SelectItem value="" text="All" />
            {(locations.data ?? []).map((location) => (
              <SelectItem
                key={location.clientLocnCode}
                value={location.clientLocnCode ?? ''}
                text={locationLabel(location)}
              />
            ))}
          </Select>
          <EmptyCell />

          {/* Row 5: the structure */}
          {multiSelect(
            'structureTypeClassCode',
            'Type/class',
            'All',
            codeOptions(codeTables.structureTypeClassCodes),
          )}
          {multiSelect(
            'superstructureTypeCode',
            'Superstructure type',
            'All',
            codeOptions(codeTables.superstructureTypeCodes),
          )}
          {multiSelect(
            'culvertTypeCode',
            'Culvert type',
            'All',
            codeOptions(codeTables.culvertTypeCodes),
          )}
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

              {codeSelect(
                'structureCurbTypeCode',
                'Curb type',
                'All',
                codeTables.structureCurbTypeCodes,
              )}
              {codeSelect(
                'specialEquipmentCode',
                'Special equipment requirements',
                'All',
                codeTables.specialEquipmentCodes,
              )}
              {multiSelect(
                'specialAccessCode',
                'Special access requirements',
                'All',
                codeOptions(codeTables.specialAccessCodes),
              )}
              {codeSelect('builtByCode', 'Built for', 'All', codeTables.builtByCodes)}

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
