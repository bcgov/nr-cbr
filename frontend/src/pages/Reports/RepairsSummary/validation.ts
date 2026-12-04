import { checkFields, isKilometre, KILOMETRES_MESSAGE } from '../validation';

import type { RepairsSummaryCriteria } from './types';

export type CriteriaErrors = Partial<Record<keyof RepairsSummaryCriteria, string>>;

/** The form's one rule: kilometres a number, as on the Structure Inventory reports. */
export const criteriaErrors = (criteria: RepairsSummaryCriteria): CriteriaErrors => {
  const errors: CriteriaErrors = {};
  checkFields(criteria, ['kiloStart', 'kiloEnd'], isKilometre, KILOMETRES_MESSAGE, errors);
  return errors;
};
