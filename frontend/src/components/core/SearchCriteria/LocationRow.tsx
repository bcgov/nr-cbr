import MultiCodeSelect from '@/components/core/MultiCodeSelect';

import type { AreaOption, OrgUnitOption } from '@/types/configuration';

import {
  areaOptions,
  districtsInAreas,
  orgUnitOptions,
  withIsNull,
  type MultiFields,
} from '@/components/core/MultiCodeSelect/options';

/** The row's four filters, by role: each form names them its own way. */
export type LocationField = 'area' | 'district' | 'management' | 'business';

type Props<C> = {
  /** The id and test id prefix: `site-search`. */
  prefix: string;
  /** The form's names for the four, which make the ids: `site-search-orgUnit`. */
  names: Record<LocationField, MultiFields<C>>;
  criteria: C;
  onChange: <K extends keyof C>(field: K, value: C[K]) => void;
  codeTables: {
    areas: AreaOption[];
    forestDistricts: OrgUnitOption[];
    managementAreas: OrgUnitOption[];
    businessAreas: OrgUnitOption[];
  };
  codeTablesLoading: boolean;
  /** Management areas alone reload mid-form, when the district changes. */
  managementAreasLoading: boolean;
  /** "Is null" first in BCTS business area: what no business area holds. */
  businessIsNull?: boolean;
};

/**
 * The search forms' location row: Area | Forest district | Management area | BCTS business area.
 *
 * <p>Areas picked narrow Forest district to their districts, and a district outside them is dropped
 * — Management area with it, as the page drops a removed district's areas. Management area is
 * unavailable, and says why, until a district is chosen: its list is the districts' areas.
 */
const LocationRow = <C extends object>({
  prefix,
  names,
  criteria,
  onChange: change,
  codeTables: { areas, forestDistricts: districts, managementAreas, businessAreas },
  codeTablesLoading,
  managementAreasLoading,
  businessIsNull = false,
}: Props<C>) => {
  const values = Object.fromEntries(
    Object.entries(names).map(([role, name]) => [role, criteria[name as keyof C] as string[]]),
  ) as Record<LocationField, string[]>;
  const onChange = (field: LocationField, picked: string[]) =>
    change(names[field], picked as C[MultiFields<C>]);
  const changeAreas = (picked: string[]) => {
    onChange('area', picked);
    const within = new Set(
      districtsInAreas(districts, areas, picked).map((district) => district.orgUnitNo),
    );
    const kept = values.district.filter((district) => within.has(district));
    if (kept.length !== values.district.length) onChange('district', kept);
  };
  const business = orgUnitOptions(businessAreas);
  return (
    <>
      <MultiCodeSelect
        id={`${prefix}-${names.area}`}
        titleText="Area"
        placeholder="All"
        options={areaOptions(areas)}
        selected={values.area}
        onChange={changeAreas}
        disabled={codeTablesLoading}
        size="sm"
      />
      <MultiCodeSelect
        id={`${prefix}-${names.district}`}
        titleText="Forest district"
        placeholder="All"
        options={orgUnitOptions(districtsInAreas(districts, areas, values.area))}
        selected={values.district}
        onChange={(picked) => onChange('district', picked)}
        filterable
        disabled={codeTablesLoading}
        size="sm"
      />
      <MultiCodeSelect
        id={`${prefix}-${names.management}`}
        titleText="Management area"
        placeholder="All"
        options={orgUnitOptions(managementAreas)}
        selected={values.management}
        onChange={(picked) => onChange('management', picked)}
        filterable
        disabled={codeTablesLoading || managementAreasLoading}
        unavailable={values.district.length === 0 ? 'Select a forest district first' : undefined}
        size="sm"
      />
      <MultiCodeSelect
        id={`${prefix}-${names.business}`}
        titleText="BCTS business area"
        placeholder="All"
        options={businessIsNull ? withIsNull(business) : business}
        selected={values.business}
        onChange={(picked) => onChange('business', picked)}
        filterable
        disabled={codeTablesLoading}
        size="sm"
      />
    </>
  );
};

export default LocationRow;
