import { Select, SelectItem, TextInput, Toggle } from '@carbon/react';

import MultiCodeSelect from '@/components/core/MultiCodeSelect';
import { requiredLabel } from '@/utils/requiredLabel';

import { DAY, MONTH, type Calendar } from './calendar';
import CalendarRangeField from './CalendarRangeField';

import type { AreaOption, CodeOption, OrgUnitOption } from '@/types/configuration';

import {
  codeOptions,
  orgUnitOptions,
  type MultiCodeOption,
} from '@/components/core/MultiCodeSelect/options';

/** "PB - Permanent Bridge"; a missing half degrades to the other rather than "PB - undefined". */
const label = (code: string | null, description: string | null): string =>
  [code, description].filter(Boolean).join(' - ');

type Context<C extends object> = {
  /** The prefix of every box's id and test id — the report's. */
  id: string;
  criteria: C;
  /** The errors to show now — `useFieldErrors().shown`. */
  shown: Partial<Record<keyof C & string, string | undefined>>;
  /** A box was left — `useFieldErrors().leave`. */
  leave: (field: keyof C & string) => void;
  onChange: <K extends keyof C>(field: K, value: C[K]) => void;
  /** Disables the selects while their contents are still unknown. */
  codeTablesLoading: boolean;
};

/**
 * The boxes a report's criteria form is built from — a text box, a code or org-unit select, a
 * "from – to" range of numbers, months or days, a toggle — each bound to one criterion by name, as
 * Structure Search builds its form. Shared by the reports so their criteria read and behave alike.
 */
export const criteriaFields = <C extends object>({
  id,
  criteria,
  shown,
  leave,
  onChange,
  codeTablesLoading,
}: Context<C>) => {
  type Field = keyof C & string;

  const text = (
    field: Field,
    labelText: string,
    maxLength: number,
    extra?: { placeholder?: string; inputMode?: 'decimal' | 'numeric'; hideLabel?: boolean },
  ) => (
    <TextInput
      id={`${id}-${field}`}
      data-testid={`${id}-${field}`}
      labelText={labelText}
      maxLength={maxLength}
      value={String(criteria[field] ?? '')}
      invalid={Boolean(shown[field])}
      invalidText={shown[field]}
      onChange={(event) => onChange(field, event.target.value as C[Field])}
      onBlur={() => leave(field)}
      {...extra}
    />
  );

  /** A select of fixed choices, "any" first — legacy's Yes/No selects, and the code selects. */
  const select = (
    field: Field,
    labelText: string,
    anyText: string,
    choices: readonly { value: string; text: string }[],
  ) => (
    <Select
      id={`${id}-${field}`}
      data-testid={`${id}-${field}`}
      labelText={labelText}
      disabled={codeTablesLoading}
      value={String(criteria[field] ?? '')}
      onChange={(event) => onChange(field, event.target.value as C[Field])}
    >
      <SelectItem value="" text={anyText} />
      {choices.map((choice) => (
        <SelectItem key={choice.value} value={choice.value} text={choice.text} />
      ))}
    </Select>
  );

  /**
   * Area — legacy's single-choice list of the three Areas. Picking one narrows the Forest District
   * list to its districts (see {@link districtsInArea}) and drops any district picked outside it,
   * as legacy's did: kept, it would match nothing and say nothing. A district picked does not set
   * the Area. The form must have `areaOrgUnit` and `orgUnit` — one district, or a list.
   */
  const areaSelect = (areas: readonly AreaOption[]) => {
    const values = criteria as Record<string, unknown>;
    const change = (area: string) => {
      onChange('areaOrgUnit' as Field, area as C[Field]);
      const inArea = areas.find((option) => option.orgUnitNo === area)?.districts;
      if (!inArea) {
        return;
      }
      const districts = values.orgUnit;
      if (Array.isArray(districts)) {
        const kept = (districts as string[]).filter((district) => inArea.includes(district));
        if (kept.length !== districts.length) {
          onChange('orgUnit' as Field, kept as C[Field]);
        }
      } else if (typeof districts === 'string' && districts !== '' && !inArea.includes(districts)) {
        onChange('orgUnit' as Field, '' as C[Field]);
      }
    };
    return (
      <Select
        id={`${id}-areaOrgUnit`}
        data-testid={`${id}-areaOrgUnit`}
        labelText="Area"
        disabled={codeTablesLoading}
        value={typeof values.areaOrgUnit === 'string' ? values.areaOrgUnit : ''}
        onChange={(event) => change(event.target.value)}
      >
        <SelectItem value="" text="Any area" />
        {areas.map((area) => (
          <SelectItem
            key={area.orgUnitNo}
            value={area.orgUnitNo}
            text={label(area.orgUnitCode, area.orgUnitName)}
          />
        ))}
      </Select>
    );
  };

  /** A code table's select, each code as "PB - Permanent Bridge"; `first` goes before the codes. */
  const codeSelect = (
    field: Field,
    labelText: string,
    anyText: string,
    options: CodeOption[],
    first: readonly { value: string; text: string }[] = [],
  ) =>
    select(field, labelText, anyText, [
      ...first,
      ...options.map((option) => ({
        value: option.code,
        text: label(option.code, option.description),
      })),
    ]);

  const orgUnitSelect = (
    field: Field,
    labelText: string,
    anyText: string,
    options: OrgUnitOption[],
    loading = codeTablesLoading,
  ) => (
    <Select
      id={`${id}-${field}`}
      data-testid={`${id}-${field}`}
      labelText={labelText}
      disabled={loading}
      value={String(criteria[field] ?? '')}
      onChange={(event) => onChange(field, event.target.value as C[Field])}
    >
      <SelectItem value="" text={anyText} />
      {options.map((option) => (
        <SelectItem
          key={option.orgUnitNo}
          value={option.orgUnitNo}
          text={label(option.orgUnitCode, option.orgUnitName)}
        />
      ))}
    </Select>
  );

  /**
   * A filter that takes several values — the dropdowns highlighted in the UAT "CBR Pick list".
   * Nothing ticked is any. The long org-unit lists get a type-to-filter box.
   */
  const multiSelect = (
    // Any field by name, as the other builders take: the criteria types say which are lists.
    field: Field,
    labelText: string,
    anyText: string,
    options: readonly MultiCodeOption[],
    { filterable = false, disabled = codeTablesLoading, required = false } = {},
  ) => (
    <MultiCodeSelect
      id={`${id}-${field}`}
      titleText={requiredLabel(labelText, required)}
      placeholder={anyText}
      options={options}
      selected={criteria[field] as string[]}
      onChange={(values) => onChange(field, values as C[Field])}
      filterable={filterable}
      disabled={disabled}
      invalidText={shown[field]}
      onBlur={() => leave(field)}
    />
  );

  /** A code table as a multi-select, each code as "PB - Permanent Bridge". */
  const codeMultiSelect = (
    field: Field,
    labelText: string,
    anyText: string,
    options: CodeOption[],
  ) => multiSelect(field, labelText, anyText, codeOptions(options));

  /** Org units as a multi-select with a type-to-filter box — the lists are long. */
  const orgUnitMultiSelect = (
    field: Field,
    labelText: string,
    anyText: string,
    options: OrgUnitOption[],
  ) => multiSelect(field, labelText, anyText, orgUnitOptions(options), { filterable: true });

  /**
   * A "from – to" pair, as on Structure Search: the legend names the pair, and the boxes carry
   * hidden labels and "From" / "To" placeholders.
   */
  const range = (
    from: Field,
    to: Field,
    labelText: string,
    kind: 'kilometres' | 'year' | 'millimetres',
  ) => {
    const box = (field: Field, end: 'From' | 'To') => {
      const common = { hideLabel: true, placeholder: end } as const;
      if (kind === 'year') {
        return text(field, `${labelText} ${end}`, 4, { ...common, inputMode: 'numeric' });
      }
      if (kind === 'millimetres') {
        return text(field, `${labelText} ${end}`, 6, { ...common, inputMode: 'numeric' });
      }
      return text(field, `${labelText} ${end}`, 9, { ...common, inputMode: 'decimal' });
    };
    return (
      <fieldset className="report-criteria__range">
        <legend className="cds--label">{labelText}</legend>
        <div className="report-criteria__range-inputs">
          {box(from, 'From')}
          <span aria-hidden="true" className="report-criteria__range-dash">
            –
          </span>
          {box(to, 'To')}
        </div>
      </fieldset>
    );
  };

  const toggle = (field: Field, labelText: string) => (
    <Toggle
      id={`${id}-${field}`}
      data-testid={`${id}-${field}`}
      labelText={labelText}
      size="sm"
      toggled={Boolean(criteria[field])}
      onToggle={(checked) => onChange(field, checked as C[Field])}
    />
  );

  const calendarRange = (
    calendar: Calendar,
    from: Field,
    to: Field,
    legend: string,
    disabled?: boolean,
  ) => (
    <CalendarRangeField
      calendar={calendar}
      startId={`${id}-${from}`}
      endId={`${id}-${to}`}
      legend={legend}
      start={String(criteria[from] ?? '')}
      end={String(criteria[to] ?? '')}
      startError={shown[from]}
      endError={shown[to]}
      disabled={disabled}
      onChange={(which, value) => onChange(which === 'start' ? from : to, value as C[Field])}
      onLeave={(which) => leave(which === 'start' ? from : to)}
    />
  );

  /** A "from – to" pair of months, `yyyy/mm` — the inspection reports' Inspection Date. */
  const monthRange = (from: Field, to: Field, legend: string) =>
    calendarRange(MONTH, from, to, legend);

  /** A "from – to" pair of days, `yyyy/mm/dd` — the Inspections Due reports' Next Planned date. */
  const dateRange = (from: Field, to: Field, legend: string, disabled?: boolean) =>
    calendarRange(DAY, from, to, legend, disabled);

  return {
    text,
    select,
    codeSelect,
    orgUnitSelect,
    areaSelect,
    multiSelect,
    codeMultiSelect,
    orgUnitMultiSelect,
    range,
    monthRange,
    dateRange,
    toggle,
  };
};
