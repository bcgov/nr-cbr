import { checkFields, commonCriteriaErrors, isYear, YEAR_MESSAGE } from '../validation';

import type { StructureInventorySummaryCriteria } from './types';

/** An opening width bound: unset, or whole millimetres — legacy's `######`. */
const isOpeningWidth = (value: string): boolean => value === '' || /^\d{1,6}$/.test(value);

export type CriteriaErrors = Partial<Record<keyof StructureInventorySummaryCriteria, string>>;

/**
 * Field-level messages for whatever is wrong — one per offending box, each judged on its own.
 * The shared rules, then the inventory forms' own: an opening width is whole millimetres, and
 * Estimated Closure's years four digits, as the others'. The wording matches Structure Search's
 * for the boxes the two share.
 */
export const criteriaErrors = (criteria: StructureInventorySummaryCriteria): CriteriaErrors => {
  const errors = commonCriteriaErrors(criteria);
  checkFields(
    criteria,
    ['openingWidthMin', 'openingWidthMax'],
    isOpeningWidth,
    'Opening width must be whole millimetres, e.g. 1200',
    errors,
  );
  checkFields(criteria, ['closureYearStart', 'closureYearEnd'], isYear, YEAR_MESSAGE, errors);
  return errors;
};
