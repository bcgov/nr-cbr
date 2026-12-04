import { checkFields, districtError, isKilometre, KILOMETRES_MESSAGE } from '../validation';

import type { InspectionsConductedCriteria } from './types';

import { monthRangeErrors } from '@/utils/month';

export type CriteriaErrors = Partial<Record<keyof InspectionsConductedCriteria, string>>;

/**
 * The form's rules: each Inspection Date bound a month, `yyyy/mm`, and the end not before the
 * start — as Inspection Search's. Legacy raised one page-level message for the pair. With
 * `districtRequired` — the Detail — an Area or one to eight Forest Districts, too
 * ({@link districtError}). Kilometres a number.
 */
export const criteriaErrors = (
  criteria: InspectionsConductedCriteria,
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
  const months = monthRangeErrors(criteria.inspectionDateStart, criteria.inspectionDateEnd);
  if (months.start) {
    errors.inspectionDateStart = months.start;
  }
  if (months.end) {
    errors.inspectionDateEnd = months.end;
  }
  return errors;
};
