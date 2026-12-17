import { Theme } from '@carbon/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import InspectionSearchCriteriaForm from '@/pages/InspectionSearch/InspectionSearchCriteria';
import SiteSearchCriteriaForm from '@/pages/SiteSearch/SiteSearchCriteria';
import StructureSearchCriteriaForm from '@/pages/StructureSearch/StructureSearchCriteria';

import type { ReactElement } from 'react';

import { EMPTY_CRITERIA as INSPECTION } from '@/pages/InspectionSearch/types';
import { EMPTY_CRITERIA as SITE } from '@/pages/SiteSearch/types';
import { EMPTY_CRITERIA as STRUCTURE } from '@/pages/StructureSearch/types';

// The app's real stylesheet, Carbon included: the input line depends on Carbon's label and field
// sizes, which the grid's own SCSS does not supply.
import '@/styles/index.scss';

vi.mock('@/hooks/useRoadNames', () => ({
  MIN_ROAD_NAME_TERM_LENGTH: 3,
  useRoadNames: () => ({ data: [], isFetching: false, error: null }),
}));
vi.mock('@/hooks/useClientSearch', () => ({
  useClientSearch: () => ({ data: [], isFetching: false }),
  useClientLocations: () => ({ data: [], isFetching: false }),
}));

// In the app's white theme, as the app renders it: the colour tokens are the theme's.
const show = (form: ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Theme theme="white">{form}</Theme>
    </QueryClientProvider>,
  );

const rect = (testId: string) => screen.getByTestId(testId).getBoundingClientRect();
/** The bottom of a field's input: fields on one row share it. */
const inputLine = (testId: string) => Math.round(rect(testId).bottom);
/** Where a field's column starts. */
const column = (testId: string) =>
  Math.round(
    screen.getByTestId(testId).closest('.search-criteria > *')!.getBoundingClientRect().left,
  );

const noop = () => undefined;

/** One of the grid's four equal columns: its width less three 32px gutters, quartered. */
const columnWidth = () =>
  (document.querySelector('.search-criteria')!.getBoundingClientRect().width - 3 * 32) / 4;

beforeEach(async () => {
  await page.viewport(1600, 900);
});

describe('the search filter grid', () => {
  it('lays Inspection search out in four equal columns across the width, pairs halving one', () => {
    show(
      <InspectionSearchCriteriaForm
        criteria={INSPECTION}
        codeTables={{
          structureTypeClassCodes: [],
          inspectionTypeCodes: [],
          inspectionReportStatusCodes: [],
          areas: [],
          forestDistricts: [],
          managementAreas: [],
          businessAreas: [],
          inspectionReviewers: [],
        }}
        onChange={noop}
        onSearch={noop}
        onReset={noop}
      />,
    );
    const id = (field: string) => `inspection-search-${field}`;

    // The full width: four equal columns, 32px apart, the last ending where the form does.
    const grid = document.querySelector('.search-criteria')!.getBoundingClientRect();
    expect(Math.round(grid.width)).toBe(Math.round(document.body.getBoundingClientRect().width));
    const col = columnWidth();
    const left = column(id('siteId'));
    expect(column(id('inspectionDateStart')) - left).toBe(Math.round(2 * (col + 32)));
    expect(column(id('reviewerUserId')) - left).toBe(Math.round(3 * (col + 32)));
    // Half columns: half a column each, 16px between.
    const half = (col - 16) / 2;
    expect(Math.round(rect(id('siteId')).width)).toBe(Math.round(half));
    expect(Math.round(rect(id('structureName')).left - rect(id('siteId')).left)).toBe(
      Math.round(half + 16),
    );
    // Sm inputs.
    expect(Math.round(rect(id('siteId')).height)).toBe(32);

    // Row 1 shares one input line, the date range included.
    for (const field of ['structureName', 'inspectionDateStart', 'inspectionDateEnd']) {
      expect(inputLine(id(field))).toBe(inputLine(id('siteId')));
    }
    expect(inputLine(id('inspectionTypeCode'))).toBe(inputLine(id('siteId')));
    // Row 3.
    for (const field of ['roadSectionId', 'inspectorName', 'reviewerUserId']) {
      expect(inputLine(id(field))).toBe(inputLine(id('forestFileId')));
    }

    // "All", nothing chosen, is drawn as a value in every kind of list — not placeholder grey.
    const primary = getComputedStyle(screen.getByTestId(id('inspectionTypeCode'))).color;
    for (const field of ['inspectionReportStatusCode', 'structureTypeClassCode']) {
      const label = screen.getByTestId(id(field)).querySelector('.cds--list-box__label')!;
      expect(getComputedStyle(label).color).toBe(primary);
    }
    const district = screen.getByTestId(id('orgUnitNo')).querySelector('input')!;
    expect(getComputedStyle(district, '::placeholder').color).toBe(primary);

    // The range's dash sits in the gap between its two inputs, at their height.
    const dash = document.querySelector('.search-criteria__dash-mark')!.getBoundingClientRect();
    expect(dash.left).toBeGreaterThanOrEqual(rect(id('inspectionDateStart')).right - 1);
    expect(dash.right).toBeLessThanOrEqual(rect(id('inspectionDateEnd')).left + 1);
    expect(Math.round(dash.bottom)).toBe(inputLine(id('inspectionDateStart')));
  });

  it('keeps the whole row level when one label wraps in a narrow column', async () => {
    // Narrow enough that "Inspection date from" takes two lines and "Inspection date to" one.
    await page.viewport(1100, 900);
    show(
      <InspectionSearchCriteriaForm
        criteria={INSPECTION}
        codeTables={{
          structureTypeClassCodes: [],
          inspectionTypeCodes: [],
          inspectionReportStatusCodes: [],
          areas: [],
          forestDistricts: [],
          managementAreas: [],
          businessAreas: [],
          inspectionReviewers: [],
        }}
        onChange={noop}
        onSearch={noop}
        onReset={noop}
      />,
    );
    const from = screen.getByText('Inspection date from');
    const to = screen.getByText('Inspection date to');
    const lineHeight = Number.parseFloat(getComputedStyle(to).lineHeight);
    // The premise: one label wraps.
    expect(from.scrollHeight).toBeGreaterThan(lineHeight * 1.5);

    await vi.waitFor(() =>
      expect(inputLine('inspection-search-inspectionDateEnd')).toBe(
        inputLine('inspection-search-inspectionDateStart'),
      ),
    );
    const dash = document.querySelector('.search-criteria__dash-mark')!.getBoundingClientRect();
    expect(Math.round(dash.bottom)).toBe(inputLine('inspection-search-inspectionDateStart')); // And with the rest of the row, not only with each other.
    for (const field of ['siteId', 'inspectionTypeCode', 'structureTypeClassCode']) {
      const box =
        field === 'structureTypeClassCode'
          ? screen.getByTestId(`inspection-search-${field}`).querySelector('.cds--list-box')!
          : screen.getByTestId(`inspection-search-${field}`);
      expect(Math.round(box.getBoundingClientRect().bottom)).toBe(
        inputLine('inspection-search-inspectionDateStart'),
      );
    }
  });

  it('puts Site search checkboxes on the input line, and the maintainer across two columns', () => {
    show(
      <SiteSearchCriteriaForm
        criteria={SITE}
        codeTables={{
          siteStatusCodes: [],
          structureInspectionStatusCodes: [],
          specialAccessCodes: [],
          siteTypeCodes: [],
          areas: [],
          forestDistricts: [],
          managementAreas: [],
          businessAreas: [],
        }}
        onChange={noop}
        onSearch={noop}
        onReset={noop}
        resetToken={0}
      />,
    );
    const id = (field: string) => `site-search-${field}`;

    for (const field of ['siteTypeCode', 'structureInspectionStatusCode']) {
      expect(inputLine(id(field))).toBe(inputLine(id('siteId')));
    }
    // Incomplete data: its box centred on the inputs' 32px line, not up with the labels.
    const line = rect(id('siteId'));
    const box = screen
      .getByRole('checkbox', { name: 'Incomplete data' })
      .closest('.cds--form-item')!;
    const middle = (box.getBoundingClientRect().top + box.getBoundingClientRect().bottom) / 2;
    expect(Math.abs(middle - (line.top + line.bottom) / 2)).toBeLessThanOrEqual(2);

    // Row 3: the kilometre range beside the road's pair.
    for (const field of ['roadSectionId', 'kiloStart', 'kiloEnd']) {
      expect(inputLine(id(field))).toBe(inputLine(id('forestFileId')));
    }
    // Row 4: Designated maintainer spans two columns and the gutter between, then its location and
    // the name.
    const maintainer = screen.getByRole('combobox', { name: 'Designated maintainer' });
    expect(
      Math.round(maintainer.closest('.search-criteria__span-2')!.getBoundingClientRect().width),
    ).toBe(Math.round(2 * columnWidth() + 32));
    expect(inputLine(id('crossingName'))).toBe(inputLine(id('clientLocationCode')));
  });

  it('opens Structure search on five rows, the rest behind Show more filters', async () => {
    show(
      <StructureSearchCriteriaForm
        criteria={STRUCTURE}
        codeTables={{
          structureTypeClassCodes: [],
          superstructureTypeCodes: [],
          structureCurbTypeCodes: [],
          culvertTypeCodes: [],
          siteStatusCodes: [],
          siteTypeCodes: [],
          specialAccessCodes: [],
          specialEquipmentCodes: [],
          builtByCodes: [],
          areas: [],
          forestDistricts: [],
          managementAreas: [],
          businessAreas: [],
        }}
        onChange={noop}
        onSearch={noop}
        onReset={noop}
        resetToken={0}
      />,
    );
    const id = (field: string) => `structure-search-${field}`;

    // Include archived structures, in column 4 of row 1, on the input line.
    const line = rect(id('structureName'));
    const archived = screen
      .getByRole('checkbox', { name: 'Include archived structures' })
      .closest('.cds--form-item')!
      .getBoundingClientRect();
    expect(
      Math.abs((archived.top + archived.bottom) / 2 - (line.top + line.bottom) / 2),
    ).toBeLessThanOrEqual(2);
    expect(column(id('includeArchived')) - column(id('structureName'))).toBe(
      Math.round(3 * (columnWidth() + 32)),
    );

    // Show more filters sits below row 5, at the first column's edge; nothing hidden is shown.
    const more = screen.getByTestId(id('more'));
    expect(more.getBoundingClientRect().top).toBeGreaterThan(rect(id('crossingName')).bottom);
    expect(Math.round(more.getBoundingClientRect().left)).toBe(column(id('structureName')));
    expect(screen.queryByTestId(id('closureYearStart'))).toBeNull();

    await userEvent.click(more);

    // The year ranges: one per column, From and To on one line, below the button.
    for (const field of ['yearBuiltEnd', 'loadRestrictionYearStart', 'closureYearEnd']) {
      expect(inputLine(id(field))).toBe(inputLine(id('yearBuiltStart')));
    }
    expect(rect(id('yearBuiltStart')).top).toBeGreaterThan(more.getBoundingClientRect().bottom);
    // Clear all + Search stay last.
    expect(rect(id('submit')).top).toBeGreaterThan(rect(id('incomplete')).bottom);
  });
});
