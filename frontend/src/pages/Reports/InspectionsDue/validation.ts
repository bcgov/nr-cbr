import { checkFields, districtError, isKilometre, KILOMETRES_MESSAGE } from '../validation';

import type { InspectionsDueCriteria } from './types';

export type CriteriaErrors = Partial<Record<keyof InspectionsDueCriteria, string>>;

/**
 * The form's rules: kilometres a number, as on the Structure Inventory reports. With
 * `districtRequired` — the Blank — an Area or one to eight Forest Districts, too
 * ({@link districtError}).
 */
export const criteriaErrors = (
  criteria: InspectionsDueCriteria,
  districtRequired = false,
): CriteriaErrors => {
  const errors: CriteriaErrors = {};
  const district = districtRequired
    ? districtError(criteria.areaOrgUnit, criteria.orgUnit)
    : undefined;
  if (district) {
    errors.orgUnit = district;
  }
  checkFields(criteria, ['kiloStart', 'kiloEnd'], isKilometre, KILOMETRES_MESSAGE, errors);
  return errors;
};
