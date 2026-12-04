import { criteriaErrors as summaryCriteriaErrors } from '../StructureInventorySummary/validation';

import type { StructureInventoryDetailedCriteria } from './types';

export type CriteriaErrors = Partial<Record<keyof StructureInventoryDetailedCriteria, string>>;

/** The Summary's rules: the two forms have the same boxes. */
export const criteriaErrors = (criteria: StructureInventoryDetailedCriteria): CriteriaErrors =>
  summaryCriteriaErrors(criteria);
