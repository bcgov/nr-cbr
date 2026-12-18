import type { StructureSearchCriteria as Criteria } from './types';

/** The year ranges, each counted as one filter behind Show more filters. */
export const YEAR_RANGES = [
  ['yearBuiltStart', 'yearBuiltEnd'],
  ['loadRestrictionYearStart', 'loadRestrictionYearEnd'],
  ['replacementYearStart', 'replacementYearEnd'],
  ['closureYearStart', 'closureYearEnd'],
] as const;

/** The fields behind Show more filters, for opening the area when one of them is in error. */
export const HIDDEN_FIELDS = new Set<string>(YEAR_RANGES.flat());

/**
 * How many filters behind Show more filters have a value: a year range counts once, whether one
 * year or both is filled — a single year already searches on its own.
 */
export const hiddenFilterCount = (criteria: Criteria): number =>
  [
    ...YEAR_RANGES.map(([from, to]) => criteria[from].trim() !== '' || criteria[to].trim() !== ''),
    criteria.structureCurbTypeCode !== '',
    criteria.specialEquipmentCode !== '',
    criteria.specialAccessCode.length > 0,
    criteria.builtByCode !== '',
    criteria.downrated,
    criteria.portableStructure,
    criteria.incomplete,
  ].filter(Boolean).length;
