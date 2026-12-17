import { describe, expect, it } from 'vitest';

import { areaOptions, districtsInAreas } from './options';

const AREAS = [
  { orgUnitNo: '1', orgUnitCode: 'RCO', orgUnitName: 'Coast Forest Region', districts: ['18'] },
  {
    orgUnitNo: '2',
    orgUnitCode: 'RNI',
    orgUnitName: 'OBSOLETE - Northern Interior Forest Region',
    districts: ['21', '26'],
  },
  { orgUnitNo: '3', orgUnitCode: 'RSI', orgUnitName: 'Southern Interior', districts: ['30'] },
];
const DISTRICTS = ['18', '21', '26', '30'].map((orgUnitNo) => ({ orgUnitNo }));

describe('the Area filter', () => {
  it('offers each Area as its code and name, without "OBSOLETE" or "Forest Region"', () => {
    expect(areaOptions(AREAS).map((option) => option.text)).toEqual([
      'RCO - Coast',
      'RNI - Northern Interior',
      'RSI - Southern Interior',
    ]);
    expect(areaOptions(AREAS)[0]).toMatchObject({ value: '1', code: 'RCO' });
  });

  it('narrows the districts to those of the Areas picked, or keeps them all with none', () => {
    expect(districtsInAreas(DISTRICTS, AREAS, [])).toEqual(DISTRICTS);
    expect(districtsInAreas(DISTRICTS, AREAS, ['2'])).toEqual([
      { orgUnitNo: '21' },
      { orgUnitNo: '26' },
    ]);
    expect(districtsInAreas(DISTRICTS, AREAS, ['1', '3'])).toEqual([
      { orgUnitNo: '18' },
      { orgUnitNo: '30' },
    ]);
  });
});
