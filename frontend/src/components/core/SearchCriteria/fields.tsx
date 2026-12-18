import { Select, SelectItem, TextInput } from '@carbon/react';

import MultiCodeSelect from '@/components/core/MultiCodeSelect';

import type { MultiCodeOption, MultiFields } from '@/components/core/MultiCodeSelect/options';
import type { CodeOption } from '@/types/configuration';

/** "ACT - Active"; a missing half degrades to the other rather than "ACT - undefined". */
const label = (code: string | null, description: string | null): string =>
  [code, description].filter(Boolean).join(' - ');

type Builders<C> = {
  /** The id and test id prefix: `site-search`, giving `site-search-siteId`. */
  prefix: string;
  criteria: C;
  errors: Partial<Record<keyof C, string>>;
  onChange: <K extends keyof C>(field: K, value: C[K]) => void;
  /** Disables the code-table fields while their lists are still unknown. */
  codeTablesLoading: boolean;
};

/**
 * The search forms' field builders, each sm, named and test-id'd by the form's prefix and field.
 *
 * <ul>
 *   <li>`text` — a box, its message beside it when the form's rules refuse it.
 *   <li>`codeSelect` — a code table's dropdown, "All" first so a choice can be undone, and each
 *       code as "ACT - Active": the code is what the business says out loud.
 *   <li>`multiSelect` — a filter that takes several values; nothing ticked is "All", no filter.
 *       `unavailable` says why it cannot be used yet.
 * </ul>
 */
export const searchFieldBuilders = <C extends object>({
  prefix,
  criteria,
  errors,
  onChange,
  codeTablesLoading,
}: Builders<C>) => {
  const value = (field: keyof C) => String(criteria[field] ?? '');

  const text = (
    field: keyof C & string,
    labelText: string,
    maxLength: number,
    extra?: { inputMode?: 'decimal' | 'numeric'; helperText?: string },
  ) => (
    <TextInput
      id={`${prefix}-${field}`}
      data-testid={`${prefix}-${field}`}
      labelText={labelText}
      size="sm"
      maxLength={maxLength}
      value={value(field)}
      invalid={field in errors}
      invalidText={errors[field]}
      onChange={(event) => onChange(field, event.target.value as C[typeof field])}
      {...extra}
    />
  );

  const codeSelect = (
    field: keyof C & string,
    labelText: string,
    options: readonly CodeOption[],
  ) => (
    <Select
      id={`${prefix}-${field}`}
      data-testid={`${prefix}-${field}`}
      labelText={labelText}
      size="sm"
      disabled={codeTablesLoading}
      value={value(field)}
      onChange={(event) => onChange(field, event.target.value as C[typeof field])}
    >
      <SelectItem value="" text="All" />
      {options.map((option) => (
        <SelectItem
          key={option.code}
          value={option.code}
          text={label(option.code, option.description)}
        />
      ))}
    </Select>
  );

  const multiSelect = (
    field: MultiFields<C>,
    labelText: string,
    options: readonly MultiCodeOption[],
    {
      filterable = false,
      disabled = codeTablesLoading,
      unavailable,
    }: { filterable?: boolean; disabled?: boolean; unavailable?: string } = {},
  ) => (
    <MultiCodeSelect
      id={`${prefix}-${field}`}
      titleText={labelText}
      placeholder="All"
      options={options}
      selected={criteria[field] as string[]}
      onChange={(values) => onChange(field, values as C[typeof field])}
      filterable={filterable}
      disabled={disabled}
      unavailable={unavailable}
      size="sm"
    />
  );

  return { text, codeSelect, multiSelect };
};
