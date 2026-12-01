import { checkFields, isKilometre, isYear, KILOMETRES_MESSAGE, YEAR_MESSAGE } from '../validation';

import type { ReplacementStructuresSummaryCriteria } from './types';

export type CriteriaErrors = Partial<Record<keyof ReplacementStructuresSummaryCriteria, string>>;

/**
 * The form's rules, as on the Structure Inventory reports: kilometres a number, each year four
 * digits, legacy's.
 */
export const criteriaErrors = (criteria: ReplacementStructuresSummaryCriteria): CriteriaErrors => {
  const errors: CriteriaErrors = {};
  checkFields(criteria, ['kiloStart', 'kiloEnd'], isKilometre, KILOMETRES_MESSAGE, errors);
  checkFields(
    criteria,
    [
      'loadRestrictionYearStart',
      'loadRestrictionYearEnd',
      'replacementYearStart',
      'replacementYearEnd',
    ],
    isYear,
    YEAR_MESSAGE,
    errors,
  );
  return errors;
};
