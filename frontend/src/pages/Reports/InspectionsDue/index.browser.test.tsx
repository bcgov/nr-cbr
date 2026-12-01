import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { INSPECTIONS_DUE_STATE_KEYS } from './types';

import InspectionsDuePage from './index';

import type { InspectionsDueVariant } from './types';

import {
  multiSelectDisabled,
  multiSelectOptions,
  toggleMultiSelect,
} from '@/config/tests/multiSelect';

const api = vi.hoisted(() => ({
  getSiteStatusCodes: vi.fn(),
  getSiteTypeCodes: vi.fn(),
  getSpecialAccessCodes: vi.fn(),
  getSpecialEquipmentCodes: vi.fn(),
  getPortableSuperstructureStatusCodes: vi.fn(),
  getStructureTypeClassCodes: vi.fn(),
  getStructureInspectionStatusCodes: vi.fn(),
  getAreas: vi.fn(),
  getForestDistricts: vi.fn(),
  getBusinessAreas: vi.fn(),
  getManagementAreas: vi.fn(),
}));
const clientApi = vi.hoisted(() => ({ searchClients: vi.fn(), clientLocations: vi.fn() }));
const reportApi = vi.hoisted(() => ({
  inspectionsDueSummary: vi.fn(),
  inspectionsDueDetailed: vi.fn(),
  inspectionsBlank: vi.fn(),
}));

vi.mock('@/services/APIs', () => ({
  default: { configuration: api, client: clientApi, report: reportApi },
}));

// The browser's save is asserted on what the page asked to save.
const saveFile = vi.hoisted(() => vi.fn());
vi.mock('@/utils/saveFile', () => ({ saveFile }));

vi.mock('@/context/pageTitle/usePageTitle', () => ({
  usePageTitle: () => ({ setPageTitle: vi.fn(), pageTitle: '' }),
}));

const display = vi.hoisted(() => vi.fn());
vi.mock('@/context/notification/useNotification', () => ({
  useNotification: () => ({ display }),
}));

const ID: Record<InspectionsDueVariant, string> = {
  summary: 'inspections-due-summary',
  detailed: 'inspections-due-detailed',
  blank: 'inspections-blank',
};

const renderPage = (variant: InspectionsDueVariant) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/reports/${ID[variant]}`]}>
        <InspectionsDuePage variant={variant} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

const byId = (variant: InspectionsDueVariant, field: string) =>
  screen.getByTestId(`${ID[variant]}-${field}`);
const type = (variant: InspectionsDueVariant, field: string, value: string) =>
  fireEvent.change(byId(variant, field), { target: { value } });

/** Ticks these Forest Districts on the Blank, once its list has loaded — the Blank needs one. */
const pickDistricts = async (...texts: string[]) => {
  const box = `${ID.blank}-orgUnit`;
  await waitFor(() => expect(multiSelectDisabled(box)).toBe(false));
  await toggleMultiSelect(box, ...texts);
};

/** Nine districts, one more than the Blank may ask for. */
const NINE_DISTRICTS = Array.from({ length: 9 }, (_, index) => ({
  orgUnitNo: String(index + 1),
  orgUnitCode: `D${index + 1}`,
  orgUnitName: `District ${index + 1}`,
}));

beforeEach(() => {
  sessionStorage.clear();
  display.mockReset();
  saveFile.mockReset();
  Object.values(reportApi).forEach((fn) => {
    fn.mockReset();
    fn.mockResolvedValue(new Blob(['%PDF']));
  });
  Object.values(api).forEach((fn) => {
    fn.mockReset();
    fn.mockResolvedValue([]);
  });
  api.getStructureTypeClassCodes.mockResolvedValue([
    { code: 'PB', description: 'Permanent Bridge' },
  ]);
  api.getStructureInspectionStatusCodes.mockResolvedValue([
    { code: 'OVR', description: 'Overdue' },
  ]);
  api.getSpecialEquipmentCodes.mockResolvedValue([{ code: 'BOAT', description: 'Boat' }]);
  api.getForestDistricts.mockResolvedValue([
    { orgUnitNo: '1', orgUnitCode: 'DPG', orgUnitName: 'Prince George' },
  ]);
});

describe('InspectionsDuePage', () => {
  const SHARED_LABELS = [
    'Inspection Status',
    'Site Type',
    'Project File ID#',
    'Br.',
    'Special Equipment Requirements',
  ];
  // Multi-selects: their labels name a list box rather than a form control.
  const MULTI_SELECT_LABELS = [
    'Type/Class',
    'Site Status',
    'Forest District',
    'Management Area',
    'BCTS Business Area',
    'Special Access Requirements',
  ];

  it.each(['summary', 'detailed', 'blank'] as const)(
    'asks the %s report for its road and kilometres, without the dates, Structure # or Close Proximity',
    async (variant) => {
      renderPage(variant);

      // Each try opens and closes the list with real clicks, so under a loaded full run the
      // default 1s can expire before the code table has loaded.
      await waitFor(
        async () =>
          expect(await multiSelectOptions(`${ID[variant]}-structureTypeClassCode`)).toEqual([
            'PB - Permanent Bridge',
          ]),
        { timeout: 5000 },
      );
      for (const label of SHARED_LABELS) {
        expect(
          screen.getByLabelText(label, { selector: 'input:not([type=radio]), select' }),
        ).toBeInTheDocument();
      }
      for (const label of MULTI_SELECT_LABELS) {
        expect(screen.getByText(label)).toBeInTheDocument();
      }
      expect(screen.getByLabelText('Area')).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: /Forest Service Road/ })).toBeInTheDocument();
      expect(screen.getByText('Kilometres')).toBeInTheDocument();
      expect(screen.queryByLabelText('Structure #')).not.toBeInTheDocument();
      expect(screen.queryByText('Close Proximity Inspection Required?')).not.toBeInTheDocument();
      expect(screen.queryByText(/Next Planned Inspection Date/)).not.toBeInTheDocument();
    },
  );

  it.each(['summary', 'detailed'] as const)(
    'sorts the %s report by Forest Service Road by default, or by Project File ID#',
    (variant) => {
      renderPage(variant);

      expect(screen.getByText('Sort By')).toBeInTheDocument();
      expect(byId(variant, 'sortBy-FOREST_SERVICE_ROAD')).toBeChecked();
      expect(byId(variant, 'sortBy-FOREST_FILE_ID')).not.toBeChecked();
    },
  );

  it('offers the Blank no Sort By: its order is fixed', () => {
    renderPage('blank');

    expect(screen.queryByText('Sort By')).not.toBeInTheDocument();
  });

  it('sends the Detailed its sort, road and kilometres, and no dates or Close Proximity kept from before', async () => {
    sessionStorage.setItem(
      INSPECTIONS_DUE_STATE_KEYS.detailed,
      JSON.stringify({
        nextPlannedInspectionDateStart: '2026/01/01',
        noNextPlannedInspectionDate: true,
        closeProximity: 'Y',
      }),
    );
    renderPage('detailed');
    type('detailed', 'forestFileId', 'R00123');
    type('detailed', 'kiloStart', '5');
    fireEvent.click(byId('detailed', 'sortBy-FOREST_FILE_ID'));

    fireEvent.click(byId('detailed', 'run-PDF'));

    await waitFor(() => expect(saveFile).toHaveBeenCalled());
    expect(reportApi.inspectionsDueDetailed).toHaveBeenCalledWith(
      expect.objectContaining({
        sortBy: 'FOREST_FILE_ID',
        forestFileId: 'R00123',
        kiloStart: '5',
      }),
      'PDF',
    );
    const [sent] = reportApi.inspectionsDueDetailed.mock.calls[0];
    for (const field of [
      'nextPlannedInspectionDateStart',
      'noNextPlannedInspectionDate',
      'closeProximity',
    ]) {
      expect(sent).not.toHaveProperty(field);
    }
  });

  it("keeps Special Equipment's None, legacy's", async () => {
    renderPage('summary');

    await waitFor(() => expect(byId('summary', 'specialEquipmentCode')).not.toBeDisabled());
    expect(
      within(byId('summary', 'specialEquipmentCode'))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Any requirement', 'None', 'BOAT - Boat']);
  });

  it('asks for kilometres as a number, and runs nothing until fixed', async () => {
    renderPage('summary');

    type('summary', 'kiloStart', '12km');
    fireEvent.click(byId('summary', 'run-PDF'));

    expect(await screen.findByText('Kilometres must be a number, e.g. 12.5')).toBeInTheDocument();
    expect(reportApi.inspectionsDueSummary).not.toHaveBeenCalled();
  });

  it.each([
    ['summary', 'inspectionsDueSummary', 'InspectionsDueSummaryReport'],
    ['detailed', 'inspectionsDueDetailed', 'InspectionsDueDetailedReport'],
    ['blank', 'inspectionsBlank', 'InspectionsBlankReport'],
  ] as const)('fetches the %s CSV and saves it under its name', async (variant, method, name) => {
    renderPage(variant);
    if (variant === 'blank') {
      await pickDistricts('DPG - Prince George');
    }

    fireEvent.click(byId(variant, 'run-CSV'));

    await waitFor(() => expect(saveFile).toHaveBeenCalled());
    expect(reportApi[method]).toHaveBeenCalledWith(expect.any(Object), 'CSV');
    expect(saveFile.mock.calls[0][1]).toMatch(new RegExp(`^${name}_\\d{4}-\\d{2}-\\d{2}\\.csv$`));
  });

  it("fetches the Summary's PDF for the criteria and saves it under its name, dated today", async () => {
    renderPage('summary');
    type('summary', 'forestFileId', 'R00123');

    fireEvent.click(byId('summary', 'run-PDF'));

    await waitFor(() => expect(saveFile).toHaveBeenCalled());
    expect(reportApi.inspectionsDueSummary).toHaveBeenCalledWith(
      expect.objectContaining({ forestFileId: 'R00123', sortBy: 'FOREST_SERVICE_ROAD' }),
      'PDF',
    );
    expect(saveFile.mock.calls[0][1]).toMatch(
      /^InspectionsDueSummaryReport_\d{4}-\d{2}-\d{2}\.pdf$/,
    );
  });

  it("fetches the Detailed's PDF, not the Summary's, and saves it under its name", async () => {
    renderPage('detailed');

    fireEvent.click(byId('detailed', 'run-PDF'));

    await waitFor(() => expect(saveFile).toHaveBeenCalled());
    expect(reportApi.inspectionsDueDetailed).toHaveBeenCalledWith(expect.any(Object), 'PDF');
    expect(reportApi.inspectionsDueSummary).not.toHaveBeenCalled();
    expect(saveFile.mock.calls[0][1]).toMatch(
      /^InspectionsDueDetailedReport_\d{4}-\d{2}-\d{2}\.pdf$/,
    );
  });

  it.each([
    ['summary', ['Download CSV', 'Download KMZ', 'Download PDF']],
    ['detailed', ['Download CSV', 'Download KMZ', 'Download PDF']],
    ['blank', ['Download CSV', 'Download PDF']],
  ] as const)('offers the %s report a KMZ only when it is a Due report', (variant, buttons) => {
    renderPage(variant);

    expect(
      screen.getAllByRole('button', { name: /^Download / }).map((button) => button.textContent),
    ).toEqual(buttons);
  });

  it("fetches the Detailed's KMZ and saves it under the report's name", async () => {
    renderPage('detailed');

    fireEvent.click(byId('detailed', 'run-KMZ'));

    await waitFor(() => expect(saveFile).toHaveBeenCalled());
    expect(reportApi.inspectionsDueDetailed).toHaveBeenCalledWith(expect.any(Object), 'KMZ');
    expect(saveFile.mock.calls[0][1]).toMatch(
      /^InspectionsDueDetailedReport_\d{4}-\d{2}-\d{2}\.kmz$/,
    );
  });

  it("fetches the Blank's PDF for its road and kilometres, and saves it under its name", async () => {
    renderPage('blank');
    type('blank', 'forestFileId', 'R00123');
    type('blank', 'kiloStart', '5');
    type('blank', 'kiloEnd', '12.5');
    await pickDistricts('DPG - Prince George');

    fireEvent.click(byId('blank', 'run-PDF'));

    await waitFor(() => expect(saveFile).toHaveBeenCalled());
    expect(reportApi.inspectionsBlank).toHaveBeenCalledWith(
      expect.objectContaining({
        forestFileId: 'R00123',
        kiloStart: '5',
        kiloEnd: '12.5',
        orgUnit: ['1'],
      }),
      'PDF',
    );
    expect(saveFile.mock.calls[0][1]).toMatch(/^InspectionsBlankReport_\d{4}-\d{2}-\d{2}\.pdf$/);
  });

  it('asks the Blank for kilometres as a number, and runs nothing until fixed', async () => {
    renderPage('blank');
    await pickDistricts('DPG - Prince George');

    type('blank', 'kiloEnd', 'ten');
    fireEvent.click(byId('blank', 'run-PDF'));

    expect(await screen.findByText('Kilometres must be a number, e.g. 12.5')).toBeInTheDocument();
    expect(reportApi.inspectionsBlank).not.toHaveBeenCalled();
  });

  it('sends the Blank no dates, Structure # or Close Proximity kept for the tab from before', async () => {
    sessionStorage.setItem(
      INSPECTIONS_DUE_STATE_KEYS.blank,
      JSON.stringify({
        structureName: 'B10',
        nextPlannedInspectionDateStart: '2026/01/01',
        closeProximity: 'Y',
      }),
    );
    renderPage('blank');
    await pickDistricts('DPG - Prince George');

    fireEvent.click(byId('blank', 'run-PDF'));

    await waitFor(() => expect(saveFile).toHaveBeenCalled());
    const [sent] = reportApi.inspectionsBlank.mock.calls[0];
    for (const field of ['structureName', 'nextPlannedInspectionDateStart', 'closeProximity']) {
      expect(sent).not.toHaveProperty(field);
    }
  });

  it.each(['CSV', 'PDF'] as const)(
    'refuses the Blank as a %s until an Area or a Forest District is picked',
    async (format) => {
      renderPage('blank');

      fireEvent.click(byId('blank', `run-${format}`));

      expect(
        await screen.findByText('Select an Area or at least one Forest District.'),
      ).toBeInTheDocument();
      expect(reportApi.inspectionsBlank).not.toHaveBeenCalled();
    },
  );

  it('runs the Blank for an Area alone', async () => {
    api.getAreas.mockResolvedValue([
      { orgUnitNo: '1833', orgUnitCode: 'NOR', orgUnitName: 'Northern', districts: ['1'] },
    ]);
    renderPage('blank');
    await waitFor(() => expect(byId('blank', 'areaOrgUnit')).not.toBeDisabled());
    await screen.findByRole('option', { name: 'NOR - Northern' });
    type('blank', 'areaOrgUnit', '1833');

    fireEvent.click(byId('blank', 'run-PDF'));

    await waitFor(() => expect(saveFile).toHaveBeenCalled());
    expect(reportApi.inspectionsBlank).toHaveBeenCalledWith(
      expect.objectContaining({ areaOrgUnit: '1833', orgUnit: [] }),
      'PDF',
    );
  });

  it('refuses more than eight Forest Districts on the Blank, and runs with eight', async () => {
    api.getForestDistricts.mockResolvedValue(NINE_DISTRICTS);
    renderPage('blank');
    const all = NINE_DISTRICTS.map((unit) => `${unit.orgUnitCode} - ${unit.orgUnitName}`);
    await pickDistricts(...all);

    fireEvent.click(byId('blank', 'run-PDF'));

    expect(await screen.findByText('Select no more than 8 Forest Districts.')).toBeInTheDocument();
    expect(reportApi.inspectionsBlank).not.toHaveBeenCalled();

    await toggleMultiSelect(`${ID.blank}-orgUnit`, all[8]);
    await waitFor(() =>
      expect(screen.queryByText('Select no more than 8 Forest Districts.')).toBeNull(),
    );
    fireEvent.click(byId('blank', 'run-PDF'));

    await waitFor(() => expect(saveFile).toHaveBeenCalled());
    expect(reportApi.inspectionsBlank).toHaveBeenCalledWith(
      expect.objectContaining({ orgUnit: ['1', '2', '3', '4', '5', '6', '7', '8'] }),
      'PDF',
    );
  });

  it.each([
    ['summary', 'inspectionsDueSummary'],
    ['detailed', 'inspectionsDueDetailed'],
  ] as const)(
    'runs the %s report with neither an Area nor a Forest District',
    async (variant, method) => {
      renderPage(variant);

      fireEvent.click(byId(variant, 'run-PDF'));

      await waitFor(() => expect(reportApi[method]).toHaveBeenCalled());
      expect(screen.queryByText('Select an Area or at least one Forest District.')).toBeNull();
    },
  );

  it('keeps each report its own criteria for the tab, and Clear goes back to the defaults', async () => {
    const { unmount } = renderPage('detailed');
    type('detailed', 'forestFileId', 'R00123');
    type('detailed', 'kiloEnd', '20');
    fireEvent.click(byId('detailed', 'sortBy-FOREST_FILE_ID'));
    unmount();

    renderPage('detailed');
    expect(byId('detailed', 'forestFileId')).toHaveValue('R00123');
    expect(byId('detailed', 'kiloEnd')).toHaveValue('20');
    expect(byId('detailed', 'sortBy-FOREST_FILE_ID')).toBeChecked();
    expect(sessionStorage.getItem(INSPECTIONS_DUE_STATE_KEYS.summary)).toBeNull();

    fireEvent.click(byId('detailed', 'reset'));

    expect(byId('detailed', 'forestFileId')).toHaveValue('');
    expect(byId('detailed', 'kiloEnd')).toHaveValue('');
    // Clear goes back to the Detailed's own default order.
    expect(byId('detailed', 'sortBy-FOREST_SERVICE_ROAD')).toBeChecked();
  });
});
