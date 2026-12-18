/**
 * The choices a `MultiCodeSelect` offers, built from the code tables and org units — kept apart
 * from the component so the page forms can share them (and fast refresh keeps working).
 */

/**
 * One choice: what the server receives, what the list shows, and — where it has one — the code its
 * tag shows once picked ("DKA" for "DKA - Kamloops …").
 */
export type MultiCodeOption = { value: string; text: string; code?: string };

/** The criteria of `C` that are multi-selects — its `string[]` fields. */
export type MultiFields<C> = {
  [K in keyof C]: C[K] extends string[] ? K : never;
}[keyof C] &
  string;

/** "ACT - Active"; a missing half degrades to the other rather than "ACT - undefined". */
const label = (code: string | null, description: string | null): string =>
  [code, description].filter(Boolean).join(' - ');

/** A code table as choices, each "ACT - Active", in the table's order. */
export const codeOptions = (
  options: readonly { code: string; description: string | null }[],
): MultiCodeOption[] =>
  options.map((option) => ({
    value: option.code,
    text: label(option.code, option.description),
    code: option.code || undefined,
  }));

/**
 * Org units as choices — the number is the value, as `CROSSING_SITE` holds it (a code is not unique
 * across the org hierarchy); "DCK - Chilliwack …" is shown.
 */
export const orgUnitOptions = (
  options: readonly { orgUnitNo: string; orgUnitCode: string | null; orgUnitName: string | null }[],
): MultiCodeOption[] =>
  options.map((option) => ({
    value: option.orgUnitNo,
    text: label(option.orgUnitCode, option.orgUnitName),
    code: option.orgUnitCode || undefined,
  }));

/**
 * The value that means "no value at all" — the server's `CriteriaValues.NONE`. Never an org unit
 * number, so it cannot clash with one.
 */
export const IS_NULL_VALUE = 'NONE';

/**
 * The choices with "Is null" first — BCTS Business Area's, as the UAT pick list asked (2026-11),
 * finding structures held by no business area. Ticked beside an area, it finds either.
 */
export const withIsNull = (options: readonly MultiCodeOption[]): MultiCodeOption[] => [
  { value: IS_NULL_VALUE, text: 'Is null' },
  ...options,
];

/**
 * The words every option of a field without codes ends with — "Natural Resource District" — which a
 * tag leaves out. None when the options share no ending, or when one is nothing but the ending.
 */
const commonEnding = (options: readonly MultiCodeOption[]): string[] => {
  const uncoded = options
    .filter((option) => !option.code)
    .map((option) => option.text.split(/\s+/));
  if (uncoded.length < 2) return [];
  const ending: string[] = [];
  for (let back = 1; ; back += 1) {
    const word = uncoded[0].at(-back);
    if (!word || uncoded.some((words) => words.length <= back || words.at(-back) !== word)) break;
    ending.unshift(word);
  }
  return ending;
};

/**
 * What a picked option's tag shows: its code when it has one; otherwise its text without the
 * words every option in the field ends with. Decided per option: one without a code ("Is null")
 * shows its full text. The list itself always shows the full option.
 */
export const tagTexts = (options: readonly MultiCodeOption[]): Map<string, string> => {
  const ending = commonEnding(options);
  return new Map(
    options.map((option) => {
      if (option.code) return [option.value, option.code];
      const words = option.text.split(/\s+/);
      return [
        option.value,
        ending.length > 0 ? words.slice(0, words.length - ending.length).join(' ') : option.text,
      ];
    }),
  );
};

/** An Area as the configuration lists it: an org unit, with the districts that roll up into it. */
type Area = {
  orgUnitNo: string;
  orgUnitCode: string | null;
  orgUnitName: string | null;
  districts: readonly string[];
};

/** The source's "OBSOLETE" and "Forest Region", which the Area filter leaves out. */
const areaName = (name: string | null): string =>
  (name ?? '')
    .replace(/\bOBSOLETE\b[\s:–-]*/gi, '')
    // Trimmed either side rather than matched with `\s*`, which backtracks on long runs of spaces.
    .trim()
    .replace(/\bForest Region$/i, '')
    .trim();

/** The Areas as choices: "RCO - Coast", code and name only. */
export const areaOptions = (areas: readonly Area[]): MultiCodeOption[] =>
  areas.map((area) => ({
    value: area.orgUnitNo,
    text: label(area.orgUnitCode, areaName(area.orgUnitName)),
    code: area.orgUnitCode || undefined,
  }));

/**
 * The districts within the Areas picked — every district when none is. Forest District offers only
 * these once an Area is chosen.
 */
export const districtsInAreas = <D extends { orgUnitNo: string }>(
  districts: readonly D[],
  areas: readonly Area[],
  picked: readonly string[],
): D[] => {
  if (picked.length === 0) return [...districts];
  const within = new Set(
    areas.filter((area) => picked.includes(area.orgUnitNo)).flatMap((area) => area.districts),
  );
  return districts.filter((district) => within.has(district.orgUnitNo));
};
