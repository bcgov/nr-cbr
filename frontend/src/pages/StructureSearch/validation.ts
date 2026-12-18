import type { StructureSearchCriteria } from './types';

import { kilometreRangeErrors } from '@/pages/SiteSearch/validation';

/**
 * A year bound: unset, or four digits. Paired with `StructureSearchCriteria.YEAR` in the backend,
 * which enforces it; this copy tells the user before a 400 does.
 */
export const YEAR_PATTERN = /^\d{4}$/;

export const isYear = (value: string): boolean => value === '' || YEAR_PATTERN.test(value);

export const INVALID_YEAR = 'Enter a year as yyyy, e.g. 2030';
export const REVERSED_YEARS = 'Must be on or after the From year';

const YEAR_RANGES = [
  ['loadRestrictionYearStart', 'loadRestrictionYearEnd'],
  ['replacementYearStart', 'replacementYearEnd'],
  ['closureYearStart', 'closureYearEnd'],
  ['yearBuiltStart', 'yearBuiltEnd'],
] as const;

export type CriteriaErrors = Partial<Record<keyof StructureSearchCriteria, string>>;

/**
 * Field-level messages for whatever is currently wrong — one per offending box, each judged on its
 * own, as on Site Search, then each range's "to" against its "from" when both are valid. The format
 * wording is the backend's, so a message reads the same whichever side caught it.
 */
export const criteriaErrors = (criteria: StructureSearchCriteria): CriteriaErrors => {
  const errors: CriteriaErrors = {};
  const kilometres = kilometreRangeErrors(criteria.kiloStart, criteria.kiloEnd);
  if (kilometres.start) errors.kiloStart = kilometres.start;
  if (kilometres.end) errors.kiloEnd = kilometres.end;
  for (const [from, to] of YEAR_RANGES) {
    if (!isYear(criteria[from])) errors[from] = INVALID_YEAR;
    if (!isYear(criteria[to])) errors[to] = INVALID_YEAR;
    if (
      criteria[from] !== '' &&
      criteria[to] !== '' &&
      !errors[from] &&
      !errors[to] &&
      Number(criteria[from]) > Number(criteria[to])
    ) {
      errors[to] = REVERSED_YEARS;
    }
  }
  return errors;
};
