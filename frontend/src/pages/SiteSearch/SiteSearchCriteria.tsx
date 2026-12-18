import { RadioButton, RadioButtonGroup } from '@carbon/react';

import RoadNameCombo from '@/components/core/RoadNameCombo';
import {
  FilterCheckbox,
  HalfPair,
  SearchActions,
  SearchGrid,
} from '@/components/core/SearchCriteria';
import { searchFieldBuilders } from '@/components/core/SearchCriteria/fields';
import LocationRow from '@/components/core/SearchCriteria/LocationRow';
import MaintainerRow from '@/components/core/SearchCriteria/MaintainerRow';

import { criteriaErrors } from './validation';

import type { CodeOption, OrgUnitOption, SiteSearchCriteria as Criteria } from './types';
import type { AreaOption } from '@/types/configuration';
import type { FC, SubmitEventHandler } from 'react';

import { codeOptions } from '@/components/core/MultiCodeSelect/options';
import { PickFieldsContext } from '@/components/core/PickFields/context';
import { usePickFields } from '@/components/core/PickFields/usePickFields';
import { focusFirstError } from '@/components/core/SearchCriteria/focusFirstError';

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

/** The location row's filters, by Site search's names for them. */
const LOCATION_NAMES = {
  area: 'areaOrgUnit',
  district: 'orgUnit',
  management: 'managementOrgUnit',
  business: 'businessAreaOrgUnit',
} as const;

/**
 * The Site Search criteria form.
 *
 * <p>Every field from the legacy `site_search.jsp` — its three maintainer boxes made one lookup
 * here — laid out as the search pages' design has them (item 5 handoff): four rows on the shared
 * four-column grid, sentence-case labels, Incomplete data as a checkbox and Capital road as
 * Any / Yes / No. Typed maintainer text that is not a pick still searches, by name, as it did
 * before the lookup existed: several distinct clients carry a name like "canfor".
 */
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
  const errors = criteriaErrors(criteria);
  const hasErrors = Object.keys(errors).length > 0;
  const picks = usePickFields();
  const { text, codeSelect, multiSelect } = searchFieldBuilders({
    prefix: 'site-search',
    criteria,
    errors,
    onChange,
    codeTablesLoading,
  });

  // Typed as the handler rather than the event: React 19 deprecated `FormEvent`.
  const submit: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    // The messages sit beside their boxes, and a road typed and not picked stops it too; the
    // backend rejects the same values with a 400, because the browser is not the only caller.
    const picked = picks.check();
    if (hasErrors || !picked) {
      focusFirstError(event.currentTarget);
      return;
    }
    onSearch();
  };

  return (
    <PickFieldsContext.Provider value={picks.value}>
      <form onSubmit={submit} data-testid="site-search-form" className="site-search__form">
        <SearchGrid>
          {/* Row 1 */}
          <HalfPair>
            {text('siteId', 'Site #', 14)}
            {codeSelect('siteTypeCode', 'Site type', codeTables.siteTypeCodes)}
          </HalfPair>
          {multiSelect('siteStatusCode', 'Status', codeOptions(codeTables.siteStatusCodes))}
          <HalfPair>
            {codeSelect(
              'structureInspectionStatusCode',
              'Inspection status',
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
            codeOptions(codeTables.specialAccessCodes),
          )}

          {/* Row 2: the location */}
          <LocationRow
            prefix="site-search"
            names={LOCATION_NAMES}
            criteria={criteria}
            onChange={onChange}
            codeTables={codeTables}
            codeTablesLoading={codeTablesLoading}
            managementAreasLoading={managementAreasLoading}
          />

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
          {/* 9 characters: the column is NUMBER(8,2), so 999999.99 is a legal bound. Decimal
              rather than a number input, which brings spinners and drops what it cannot parse. */}
          <HalfPair range>
            {text('kiloStart', 'Kilometres from', 9, { inputMode: 'decimal' })}
            {text('kiloEnd', 'Kilometres to', 9, { inputMode: 'decimal' })}
          </HalfPair>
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

          {/* Row 4: the maintainer, then the crossing */}
          <MaintainerRow
            prefix="site-search"
            clientNumber={criteria.clientNumber}
            clientLocationCode={criteria.clientLocationCode}
            maintainerLabel={criteria.maintainerLabel}
            searchByName
            resetToken={resetToken}
            onChange={onChange}
          />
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
