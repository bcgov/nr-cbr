import type { SiteSearchCriteria } from './types';

/**
 * A kilometre bound: unset, or a decimal that fits `CROSSING_SITE`'s `NUMBER(8,2)` — up to six
 * integer digits and two decimal places.
 *
 * <p>Paired with `SiteSearchCriteria.DECIMAL` in the backend, which must say the same thing. The
 * backend is the one that enforces it, because the browser is not the only caller; this copy exists
 * so the user is told before submitting rather than by a 400.
 *
 * <p>Narrower than legacy, which accepts anything `new Double(...)` parses — `1e3`, a leading `-`,
 * and values far too large for the column all pass its check and then match nothing.
 */
export const KILOMETRE_PATTERN = /^\d{1,6}(\.\d{1,2})?$/;

export const isKilometre = (value: string): boolean =>
  value === '' || KILOMETRE_PATTERN.test(value);

export const INVALID_KILOMETRES = 'Kilometres must be a number, e.g. 12.5';
export const REVERSED_KILOMETRES = 'Must be on or after Kilometres from';

/**
 * The messages for a kilometre range: each bound judged on its own, then — when both are numbers —
 * "to" checked against "from", the message on "to". Before this a reversed range ran and found
 * nothing, which reads as "no sites there".
 */
export const kilometreRangeErrors = (
  start: string,
  end: string,
): { start?: string; end?: string } => {
  const errors: { start?: string; end?: string } = {};
  if (!isKilometre(start)) errors.start = INVALID_KILOMETRES;
  if (!isKilometre(end)) errors.end = INVALID_KILOMETRES;
  if (start !== '' && end !== '' && !errors.start && !errors.end && Number(start) > Number(end)) {
    errors.end = REVERSED_KILOMETRES;
  }
  return errors;
};

export type CriteriaErrors = Partial<Record<keyof SiteSearchCriteria, string>>;

/**
 * Field-level messages for whatever is currently wrong.
 *
 * <p>One entry per offending box, not one per range. Legacy raises a single page-level "Kilometres
 * must be numeric" for the pair, which leaves the user to work out which of the two it means.
 *
 * <p>Each bound is judged on its own first; the two are compared only when both are numbers.
 */
export const criteriaErrors = (criteria: SiteSearchCriteria): CriteriaErrors => {
  const errors: CriteriaErrors = {};
  const kilometres = kilometreRangeErrors(criteria.kiloStart, criteria.kiloEnd);
  if (kilometres.start) errors.kiloStart = kilometres.start;
  if (kilometres.end) errors.kiloEnd = kilometres.end;
  return errors;
};
