import { RadioButton, RadioButtonGroup, Select, SelectItem, TextInput } from '@carbon/react';

import ClientCombo from '@/components/core/ClientCombo';
import MultiCodeSelect from '@/components/core/MultiCodeSelect';
import RoadNameCombo from '@/components/core/RoadNameCombo';
import {
  FilterCheckbox,
  HalfPair,
  SearchActions,
  SearchGrid,
  SpanTwo,
} from '@/components/core/SearchCriteria';

import { criteriaErrors } from './validation';

import type { CodeOption, OrgUnitOption, SiteSearchCriteria as Criteria } from './types';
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
} from '@/components/core/MultiCodeSelect/options';
import { PickFieldsContext } from '@/components/core/PickFields/context';
import { usePickFields } from '@/components/core/PickFields/usePickFields';
import { focusFirstError } from '@/components/core/SearchCriteria/focusFirstError';
import { useClientLocations } from '@/hooks/useClientSearch';
import { clientLabel, locationLabel } from '@/utils/clientSearch';

export type CodeTables = {
  siteStatusCodes: CodeOption[];
  structureInspectionStatusCodes: CodeOption[];
  specialAccessCodes: CodeOption[];
  siteTypeCodes: CodeOption[];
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
  /**
   * Management areas alone, because they are the one list that reloads mid-form — they depend on
   * the chosen Forest District. Folding this into {@link codeTablesLoading} would grey out the
   * whole form every time the user changed district.
   */
  managementAreasLoading?: boolean;
  onChange: <K extends keyof Criteria>(field: K, value: Criteria[K]) => void;
  onSearch: () => void;
  onReset: () => void;
  /**
   * Bumped by the page each time Reset is pressed.
   *
   * <p>Only the Designated Maintainer lookup needs it. Carbon's ComboBox keeps its
   * `allowCustomValue` text in its own state, where emptying the criteria cannot reach it, so the
   * control is remounted to clear it — and this is what says when. Deriving the same signal from
   * the criteria going blank does not work: the criteria are also blank before the user's first
   * keystroke, so the field would remount as they began typing and swallow the character.
   */
  resetToken: number;
};

/**
 * The Site Search criteria form.
 *
 * <p>Every field from the legacy `site_search.jsp` — its three maintainer boxes made one lookup
 * here; see `selectMaintainer` — laid out as the search pages' design has them (item 5 handoff):
 * four rows on the shared four-column grid, sentence-case labels, Incomplete data as a checkbox and
 * Capital road as Any / Yes / No.
 */
/**
 * "DCK - Chilliwack Natural Resource District", the form used for both code lists and org units,
 * and the same string the results table shows for a district.
 *
 * <p>Joined rather than interpolated so a missing half degrades to the other one instead of
 * rendering "DCK - undefined" or a leading dash — reference data is not ours and a row with one
 * column empty is not worth breaking a dropdown over.
 */
const label = (code: string | null, description: string | null): string =>
  [code, description].filter(Boolean).join(' - ');

type MultiField = MultiFields<Criteria>;

const SiteSearchCriteriaForm: FC<Props> = ({
  criteria,
  codeTables,
  codeTablesLoading = false,
  managementAreasLoading = false,
  onChange,
  onSearch,
  onReset,
  resetToken,
}) => {
  // Typed as the handler rather than the event: React 19 deprecated `FormEvent` ("FormEvent
  // doesn't actually exist"), and naming the prop's own type — `onSubmit?: SubmitEventHandler<T>` —
  // means the element decides what the event is instead of this file guessing.
  const errors = criteriaErrors(criteria);
  const hasErrors = Object.keys(errors).length > 0;
  const picks = usePickFields();

  const submit: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    // Legacy runs the same check server-side and re-renders the form with a page-level message.
    // Stopping here keeps the messages beside the boxes they belong to; the backend rejects the
    // same values with a 400, because the browser is not the only caller.
    // A road typed and not picked stops it too, with its own message.
    const picked = picks.check();
    if (hasErrors || !picked) {
      focusFirstError(event.currentTarget);
      return;
    }
    onSearch();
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
    extra?: { placeholder?: string; inputMode?: 'decimal'; hideLabel?: boolean },
  ) => (
    <TextInput
      id={`site-search-${field}`}
      data-testid={`site-search-${field}`}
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

  // The locations of whichever client is chosen. Asks nothing until one is, so it never runs while
  // a name is being typed.
  const locations = useClientLocations(criteria.clientNumber);
  const noMaintainer = criteria.clientNumber === '';

  /**
   * A maintainer was picked from the lookup.
   *
   * <p>A pick names one client, not one of its offices — Location is its own filter beside this
   * one. It replaces any name still in `primaryUserName` rather than adding to it: both would
   * otherwise apply, and a user who typed "canfor" and then picked Canfor would be searching for
   * sites matching both conditions without being told.
   *
   * <p>Clearing the client clears the location with it. A location code on its own filters every
   * client's office 01 at once, which is not a question anyone means to ask.
   */
  const selectMaintainer = (client: ClientSuggestion | null) => {
    onChange('clientNumber', client?.clientNumber ?? '');
    onChange('maintainerLabel', client ? clientLabel(client) : '');
    onChange('primaryUserName', '');
    onChange('clientLocationCode', '');
  };

  /**
   * The user typed something that is not a pick.
   *
   * <p>It still searches, on the client name — which is what this field did before the lookup
   * existed, and what a term like "canfor" needs: several distinct clients carry that name, and no
   * single pick covers them. The search is not refused, because the backend has accepted a name
   * here all along.
   */
  const typeMaintainer = (term: string) => {
    onChange('primaryUserName', term);
    onChange('clientNumber', '');
    onChange('clientLocationCode', '');
    onChange('maintainerLabel', '');
  };

  /**
   * A code-table dropdown.
   *
   * <p>`anyText` is the unfiltered option — "All", first in the list so a choice can be undone,
   * and shown as the value while nothing is chosen.
   */
  const codeSelect = (
    field: keyof Criteria,
    labelText: string,
    anyText: string,
    options: CodeOption[],
  ) => (
    <Select
      id={`site-search-${field}`}
      data-testid={`site-search-${field}`}
      labelText={labelText}
      size="sm"
      disabled={codeTablesLoading}
      value={String(criteria[field])}
      onChange={(event) => onChange(field, event.target.value as never)}
    >
      {/* The legacy form's blank first option, given words. The value is still "" — no filter. */}
      <SelectItem value="" text={anyText} />
      {options.map((option) => (
        <SelectItem
          key={option.code}
          value={option.code}
          // "ACT - Active": code, then description. The code is what the business says out
          // loud and what appears in reports and on paper; the description alone leaves a user
          // translating between the two.
          text={label(option.code, option.description)}
        />
      ))}
    </Select>
  );

  /**
   * A filter that takes several values — Status, Forest District and the rest highlighted in the UAT
   * "CBR Pick list". Nothing ticked is any. The long org-unit lists get a type-to-filter box.
   */
  const multiSelect = (
    field: MultiField,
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
      id={`site-search-${field}`}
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

  /**
   * The kilometre range: "Kilometres from" and "Kilometres to", each with its own label, sharing a
   * column with a "–" between them.
   *
   * <p>`maxLength` is 9 rather than legacy's 8: the column is `NUMBER(8,2)`, so `999999.99` is a
   * legal value and eight characters cannot hold it.
   *
   * <p>`inputMode="decimal"` rather than `type="number"`: a number input brings spinners, which are
   * meaningless on a search bound, and browsers silently discard a non-numeric value instead of
   * showing it back — which would leave the field-level message describing something the user can no
   * longer see.
   */
  const kilometres = () => (
    <HalfPair range>
      {text('kiloStart', 'Kilometres from', 9, { inputMode: 'decimal' })}
      {text('kiloEnd', 'Kilometres to', 9, { inputMode: 'decimal' })}
    </HalfPair>
  );

  return (
    <PickFieldsContext.Provider value={picks.value}>
      <form onSubmit={submit} data-testid="site-search-form" className="site-search__form">
        <SearchGrid>
          {/* Row 1 */}
          <HalfPair>
            {text('siteId', 'Site #', 14)}
            {codeSelect('siteTypeCode', 'Site type', 'All', codeTables.siteTypeCodes)}
          </HalfPair>
          {multiSelect('siteStatusCode', 'Status', 'All', codeOptions(codeTables.siteStatusCodes))}
          <HalfPair>
            {codeSelect(
              'structureInspectionStatusCode',
              'Inspection status',
              'All',
              codeTables.structureInspectionStatusCodes,
            )}
            <FilterCheckbox
              id="site-search-incomplete"
              labelText="Incomplete data"
              checked={criteria.incomplete}
              onChange={(checked) => onChange('incomplete', checked)}
              inputLine
            />
          </HalfPair>
          {multiSelect(
            'specialAccessCode',
            'Special access requirements',
            'All',
            codeOptions(codeTables.specialAccessCodes),
          )}

          {/* Row 2: the location. Area narrows Forest district to its districts. */}
          <MultiCodeSelect
            id="site-search-areaOrgUnit"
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
            orgUnitOptions(codeTables.businessAreas),
            { filterable: true },
          )}

          {/* Row 3 */}
          <RoadNameCombo
            key={resetToken}
            id="site-search-forestServiceRoad"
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
          {/* Any / Yes / No: Any does not filter, No finds the sites not on a capital road. */}
          <RadioButtonGroup
            name="site-search-capitalRoad"
            data-testid="site-search-capitalRoad"
            legendText="Capital road"
            orientation="horizontal"
            valueSelected={criteria.capitalRoad || 'any'}
            onChange={(value) =>
              onChange('capitalRoad', value === 'any' ? '' : (value as Criteria['capitalRoad']))
            }
          >
            <RadioButton id="site-search-capitalRoad-any" labelText="Any" value="any" />
            <RadioButton id="site-search-capitalRoad-yes" labelText="Yes" value="true" />
            <RadioButton id="site-search-capitalRoad-no" labelText="No" value="false" />
          </RadioButtonGroup>

          {/* Row 4. The lookup replaces legacy's "Designated Maintainer Client Number", "Client
            Location Code" and "Designated Maintainer" — because a maintainer is one thing and the
            first two are halves of its key. Picking a suggestion fills both; typing a name that
            matches nothing still searches on the name.

            Remounted on Reset — see `resetToken`. Carbon keeps `allowCustomValue` text in its own
            internal state, so clearing the criteria alone would leave the typed name sitting in a
            field that no longer filters on it. */}
          <SpanTwo>
            <ClientCombo
              key={resetToken}
              id="site-search-maintainer"
              titleText="Designated maintainer"
              size="sm"
              // Typed text that is not a pick still searches, by name: no "Select…" error here.
              requirePick={false}
              selectedLabel={criteria.maintainerLabel}
              onSelect={selectMaintainer}
              onTermChange={typeMaintainer}
            />
          </SpanTwo>
          {/* Disabled until a client is chosen, and listing only locations that actually maintain a
            site: the same two rules Management area follows under Forest district. A location code
            alone would filter every client's office 01 at once. */}
          <Select
            id="site-search-clientLocationCode"
            data-testid="site-search-clientLocationCode"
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
          {text('crossingName', 'Crossing name', 20)}

          <SearchActions
            idPrefix="site-search"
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

export default SiteSearchCriteriaForm;
