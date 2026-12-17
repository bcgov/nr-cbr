import { DatePicker, DatePickerInput, Select, SelectItem, TextInput } from '@carbon/react';
import { useRef } from 'react';

import MultiCodeSelect from '@/components/core/MultiCodeSelect';
import RoadNameCombo from '@/components/core/RoadNameCombo';
import {
  FilterCheckbox,
  HalfPair,
  SearchActions,
  SearchGrid,
} from '@/components/core/SearchCriteria';

import { criteriaErrors, isMonth } from './validation';

import type {
  CodeOption,
  InspectionReviewerOption,
  InspectionSearchCriteria as Criteria,
  OrgUnitOption,
} from './types';
import type { AreaOption } from '@/types/configuration';
import type { ChangeEvent, FC, SubmitEventHandler } from 'react';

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
import { MONTH_FORMAT, formatMonth, parseMonth } from '@/utils/month';

export type CodeTables = {
  structureTypeClassCodes: CodeOption[];
  inspectionTypeCodes: CodeOption[];
  inspectionReportStatusCodes: CodeOption[];
  /** The Areas, each with its districts: the Area filter's choices, and what it narrows. */
  areas: AreaOption[];
  forestDistricts: OrgUnitOption[];
  managementAreas: OrgUnitOption[];
  businessAreas: OrgUnitOption[];
  inspectionReviewers: InspectionReviewerOption[];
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
};

/**
 * The Inspection Search criteria form.
 *
 * <p>All 19 fields from the legacy `inspection_search.jsp`, laid out as the search pages' design
 * has them (item 5 handoff): four rows on the shared four-column grid, sentence-case labels, and
 * the four yes/no filters as checkboxes, one per column, on the last row.
 *
 * <p>One legacy defect fixed by construction: every `<label for="...">` on that form names an id
 * that does not exist (`for="siteId"` against an input Struts renders as `siteId` only by
 * coincidence of the property name, `for="structureId"` against `structureName`, and so on), so
 * clicking a label focuses nothing and a screen reader announces an unlabelled box. Carbon owns the
 * association here — each field passes `labelText` and the component wires it to its own input.
 */
/**
 * "DCK - Chilliwack Natural Resource District", the form used for both code lists and org units,
 * and the same string the results table shows for a district.
 *
 * <p>Joined rather than interpolated so a missing half degrades to the other one instead of
 * rendering "DCK - undefined" or a leading dash.
 */
const label = (code: string | null, description: string | null): string =>
  [code, description].filter(Boolean).join(' - ');

const InspectionSearchCriteriaForm: FC<Props> = ({
  criteria,
  codeTables,
  codeTablesLoading = false,
  managementAreasLoading = false,
  onChange,
  onSearch,
  onReset,
}) => {
  const errors = criteriaErrors(criteria);
  const hasErrors = Object.keys(errors).length > 0;
  const picks = usePickFields();

  /**
   * What each calendar has been told, held still while a month is half-typed.
   *
   * <p>Carbon pushes `value` down into flatpickr on every change, and flatpickr answers a value it
   * cannot parse by blanking the box — so handing it the live criterion would erase "2026/0" the
   * instant the user typed the "0" on the way to "2026/01". Only a month flatpickr can read is ever
   * forwarded; anything mid-edit leaves the last readable one in place, and the box keeps what the
   * user is typing.
   */
  const parsable = useRef({ inspectionDateStart: '', inspectionDateEnd: '' });
  if (isMonth(criteria.inspectionDateStart)) {
    parsable.current.inspectionDateStart = criteria.inspectionDateStart;
  }
  if (isMonth(criteria.inspectionDateEnd)) {
    parsable.current.inspectionDateEnd = criteria.inspectionDateEnd;
  }

  // Typed as the handler rather than the event: React 19 deprecated `FormEvent`, and naming the
  // prop's own type means the element decides what the event is instead of this file guessing.
  const submit: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    // Legacy refuses an empty form here with `errors.search.select`, and so did this screen until
    // the search was wired. It does not any more, for the same reason Site Search does not: that
    // refusal exists because the legacy query was unpaginated, so "no criteria" meant returning
    // every inspection in the province in one page. The search is paged server-side now, which
    // makes "show me everything, twenty at a time" an ordinary and cheap request. The two search
    // screens have to agree on this, and they do.
    //
    // Legacy runs the field checks server-side too and re-renders the form with page-level
    // messages. Stopping here keeps the messages beside the boxes they belong to; the backend will
    // reject the same values with a 400, because the browser is not the only caller.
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
    const kept = criteria.orgUnitNo.filter((district) => within.has(district));
    if (kept.length !== criteria.orgUnitNo.length) onChange('orgUnitNo', kept);
  };

  const text = (
    field: keyof Criteria,
    labelText: string,
    maxLength: number,
    extra?: { placeholder?: string; hideLabel?: boolean },
  ) => (
    <TextInput
      id={`inspection-search-${field}`}
      data-testid={`inspection-search-${field}`}
      labelText={labelText}
      size="sm"
      maxLength={maxLength}
      value={String(criteria[field])}
      invalid={field in errors}
      invalidText={errors[field]}
      onChange={(event) => {
        onChange(field, event.target.value as never);
        // Without a Site # there is no site to widen: Include structures previously at this site
        // goes back to unticked, rather than staying ticked and ignored.
        if (
          field === 'siteId' &&
          event.target.value.trim() === '' &&
          criteria.findMovedStructures
        ) {
          onChange('findMovedStructures', false);
        }
      }}
      {...extra}
    />
  );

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
      id={`inspection-search-${field}`}
      data-testid={`inspection-search-${field}`}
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
          // "ROUT - Routine": code, then description. The code is what the business says out
          // loud and what appears in reports and on paper.
          text={label(option.code, option.description)}
        />
      ))}
    </Select>
  );

  /**
   * A filter that takes several values — the dropdowns highlighted in the UAT "CBR Pick list".
   * Nothing ticked is "All", no filter. The long org-unit lists get a type-to-filter box.
   * `unavailable` says why the field cannot be used yet.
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
      id={`inspection-search-${field}`}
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
   * One end of the inspection date range: a `yyyy/mm` month, picked from a calendar or typed.
   *
   * <p>Each end carries its own full label ("Inspection date from") and the format as its helper.
   *
   * <p>The two calendars are deliberately not chained to each other by `minDate`/`maxDate`. Doing
   * so reads well until someone types: an end month earlier than the start puts the *start* box out
   * of its own picker's range, flatpickr empties that box, and the criterion behind it is left
   * holding a month the form no longer shows. An impossible range is caught by `validation.ts`
   * instead, where it can be explained rather than silently swallowed.
   *
   * <p>Three handlers, each covering a different way the box can change:
   *
   * <ul>
   *   <li>`onChange` — a calendar pick, and every keystroke. The criterion tracks the typing, so
   *       the format message appears as the mistake is being made rather than at submit.
   *   <li>`onBlur` — leaving the box. flatpickr has already re-read the text by then, padding
   *       `2026/3` to `2026/03` or clearing it if it is not a month at all, and this copies its
   *       verdict back. Without it the criterion would keep a value the box no longer shows, and
   *       the search would run on something invisible.
   *   <li>`pattern` — not a handler, but the same class of problem. Carbon defaults the input's
   *       pattern to `m/d/Y`, which the browser enforces on submit; a month fails it, and the form
   *       would then refuse to submit with no message anywhere on the page.
   * </ul>
   */
  const monthPicker = (field: 'inspectionDateStart' | 'inspectionDateEnd', labelText: string) => (
    <DatePicker
      datePickerType="single"
      dateFormat={MONTH_FORMAT}
      parseDate={parseMonth}
      value={parsable.current[field]}
      // The shared opt-in fix in `_overrides.scss`: a single-mode picker is hard-coded to 18rem by
      // Carbon, which overflows half of a two-column cell.
      className="cbr-date-picker"
      onChange={(dates: Date[]) => onChange(field, dates[0] ? formatMonth(dates[0]) : '')}
    >
      <DatePickerInput
        id={`inspection-search-${field}`}
        data-testid={`inspection-search-${field}`}
        labelText={labelText}
        helperText="yyyy/mm"
        size="sm"
        pattern="\d{4}/\d{1,2}"
        invalid={field in errors}
        invalidText={errors[field]}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(field, event.target.value)}
        onBlur={(event) => onChange(field, event.target.value)}
      />
    </DatePicker>
  );

  /**
   * The inspection date range: two `yyyy/mm` months.
   *
   * <p>Month-granular, because that is what the criterion is — legacy parses both bounds with
   * `SimpleDateFormat("yyyy/MM")`, and each input's helper says `yyyy/mm`. The calendar
   * underneath still offers days, because Carbon builds flatpickr without its month-select plugin and does not expose the plugin list; picking any day in January gives
   * `2026/01`, which is the month the search uses. Legacy had the same mismatch — a calendar popup
   * formatted `yyyy/MM`, so the day it collected was discarded too.
   *
   * <p>Two single pickers rather than one `range` picker, which is what this looks like it should
   * be. A range picker treats one month with the other blank as an unfinished gesture and clears it
   * when the user clicks away — but "everything from 2026/01 onwards" is a whole criterion here,
   * not half of one, and a search form has to let it stand.
   */
  const dateRange = () => (
    <HalfPair range>
      {monthPicker('inspectionDateStart', 'Inspection date from')}
      {monthPicker('inspectionDateEnd', 'Inspection date to')}
    </HalfPair>
  );

  const checkbox = (
    field:
      'closeProximity' | 'mostRecentInspections' | 'findChangedReviewed' | 'findMovedStructures',
    labelText: string,
    unavailable?: string,
  ) => (
    <FilterCheckbox
      id={`inspection-search-${field}`}
      labelText={labelText}
      checked={criteria[field]}
      onChange={(checked) => onChange(field, checked)}
      unavailable={unavailable}
    />
  );

  return (
    <PickFieldsContext.Provider value={picks.value}>
      <form
        onSubmit={submit}
        data-testid="inspection-search-form"
        className="inspection-search__form"
      >
        <SearchGrid>
          {/* Row 1 */}
          <HalfPair>
            {text('siteId', 'Site #', 14)}
            {/* The property is `structureName`, and the column behind it holds a name, but the field
              is what the business calls the structure's number. */}
            {text('structureName', 'Structure #', 14)}
          </HalfPair>
          {multiSelect(
            'inspectionReportStatusCode',
            'Inspection report status',
            'All',
            codeOptions(codeTables.inspectionReportStatusCodes),
          )}
          {dateRange()}
          <HalfPair>
            {codeSelect(
              'inspectionTypeCode',
              'Inspection type',
              'All',
              codeTables.inspectionTypeCodes,
            )}
            {multiSelect(
              'structureTypeClassCode',
              'Type/class',
              'All',
              codeOptions(codeTables.structureTypeClassCodes),
            )}
          </HalfPair>

          {/* Row 2: the location. Area narrows Forest district to its districts. */}
          <MultiCodeSelect
            id="inspection-search-areaOrgUnit"
            titleText="Area"
            placeholder="All"
            options={areaOptions(codeTables.areas)}
            selected={criteria.areaOrgUnit}
            onChange={changeAreas}
            disabled={codeTablesLoading}
            size="sm"
          />
          {multiSelect(
            'orgUnitNo',
            'Forest district',
            'All',
            orgUnitOptions(
              districtsInAreas(codeTables.forestDistricts, codeTables.areas, criteria.areaOrgUnit),
            ),
            { filterable: true },
          )}
          {multiSelect(
            'managementOrgUnitNo',
            'Management area',
            'All',
            orgUnitOptions(codeTables.managementAreas),
            {
              filterable: true,
              disabled: codeTablesLoading || managementAreasLoading,
              // Its list is the chosen districts' areas, so until one is chosen there is nothing in
              // it to filter on.
              unavailable:
                criteria.orgUnitNo.length === 0 ? 'Select a forest district first' : undefined,
            },
          )}
          {multiSelect(
            'businessAreaOrgUnitNo',
            'BCTS business area',
            'All',
            // "Is null" first: structures held by no business area (UAT pick list).
            withIsNull(orgUnitOptions(codeTables.businessAreas)),
            { filterable: true },
          )}

          {/* Row 3 */}
          <HalfPair>
            {text('forestFileId', 'Project file ID#', 10)}
            {text('roadSectionId', 'Br.', 30)}
          </HalfPair>
          <RoadNameCombo
            id="inspection-search-forestServiceRoad"
            titleText="Forest service road"
            size="sm"
            value={criteria.forestServiceRoad}
            onChange={(roadName) => onChange('forestServiceRoad', roadName)}
          />
          {text('inspectorName', 'Inspector name', 255)}
          {/* Everyone FAM has granted CBR_INSPECTION_REVIEWER, from CSS, as legacy listed its active
            reviewers (cbr-inspection-reviewer.local.md §10). One who has not reviewed yet finds
            nothing. */}
          <Select
            id="inspection-search-reviewerUserId"
            data-testid="inspection-search-reviewerUserId"
            labelText="Reviewed by"
            size="sm"
            value={criteria.reviewerUserId}
            onChange={(event) => onChange('reviewerUserId', event.target.value)}
          >
            <SelectItem value="" text="All" />
            {codeTables.inspectionReviewers.map((reviewer) => (
              // The name alone: the value is a user ID, which the list's readers know by name.
              <SelectItem
                key={reviewer.userId}
                value={reviewer.userId}
                text={reviewer.displayName}
              />
            ))}
          </Select>

          {/* Row 4: the yes/no filters, one per column. */}
          {checkbox('closeProximity', 'Only structures needing a close proximity inspection')}
          {checkbox('mostRecentInspections', 'Only the latest inspection of each structure')}
          {checkbox('findChangedReviewed', 'Only inspections reopened after review')}
          {/* Only with a Site #: it widens a site's search to the structures once there. */}
          {checkbox(
            'findMovedStructures',
            'Include structures previously at this site',
            criteria.siteId.trim() === '' ? 'Enter a site # first' : undefined,
          )}

          <SearchActions
            idPrefix="inspection-search"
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

export default InspectionSearchCriteriaForm;
