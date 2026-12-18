import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ReplacementStructuresSummaryPage, {
  REPLACEMENT_STRUCTURES_SUMMARY_STATE_KEY,
} from './index';

import {
  multiSelectOptions,
  multiSelectSelected,
  multiSelectText,
  toggleMultiSelect,
} from '@/config/tests/multiSelect';

const api = vi.hoisted(() => ({
  getSiteStatusCodes: vi.fn(),
  getSiteTypeCodes: vi.fn(),
  getSpecialAccessCodes: vi.fn(),
  getPortableSuperstructureStatusCodes: vi.fn(),
  getAreas: vi.fn(),
  getForestDistricts: vi.fn(),
  getBusinessAreas: vi.fn(),
  getManagementAreas: vi.fn(),
}));
const clientApi = vi.hoisted(() => ({ searchClients: vi.fn(), clientLocations: vi.fn() }));
const reportApi = vi.hoisted(() => ({ replacementStructuresSummary: vi.fn() }));

vi.mock('@/services/APIs', () => ({
  default: { configuration: api, client: clientApi, report: reportApi },
}));

const saveFile = vi.hoisted(() => vi.fn());
vi.mock('@/utils/saveFile', () => ({ saveFile }));

vi.mock('@/context/pageTitle/usePageTitle', () => ({
  usePageTitle: () => ({ setPageTitle: vi.fn(), pageTitle: '' }),
}));

const display = vi.hoisted(() => vi.fn());
vi.mock('@/context/notification/useNotification', () => ({
  useNotification: () => ({ display }),
}));

const renderPage = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/reports/replacement-structures-summary']}>
        <ReplacementStructuresSummaryPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

const byId = (field: string) => screen.getByTestId(`replacement-structures-summary-${field}`);
const type = (field: string, value: string) => fireEvent.change(byId(field), { target: { value } });

const YEAR_MESSAGE = 'Enter a year as yyyy, e.g. 2030';

beforeEach(() => {
  sessionStorage.clear();
  display.mockReset();
  saveFile.mockReset();
  reportApi.replacementStructuresSummary.mockReset();
  reportApi.replacementStructuresSummary.mockResolvedValue(new Blob(['%PDF']));
  Object.values(api).forEach((fn) => {
    fn.mockReset();
    fn.mockResolvedValue([]);
  });
  api.getSiteStatusCodes.mockResolvedValue([{ code: 'ACT', description: 'Active' }]);
  api.getForestDistricts.mockResolvedValue([
    { orgUnitNo: '1', orgUnitCode: 'DPG', orgUnitName: 'Prince George' },
    { orgUnitNo: '2', orgUnitCode: 'DMH', orgUnitName: '100 Mile House' },
  ]);
  api.getManagementAreas.mockImplementation((district: string) =>
    Promise.resolve([
      { orgUnitNo: `${district}0`, orgUnitCode: 'MA', orgUnitName: `Area of ${district}` },
    ]),
  );
});

describe('ReplacementStructuresSummaryPage', () => {
  it("offers legacy's criteria, Area among them, with no Sort By", async () => {
    renderPage();

    await waitFor(
      async () =>
        expect(await multiSelectOptions('replacement-structures-summary-siteStatusCode')).toEqual([
          'ACT - Active',
        ]),
      { timeout: 5000 },
    );
    expect(screen.getByLabelText('Site Type')).toBeInTheDocument();
    // Multi-selects: their labels name a list box rather than a form control.
    for (const label of [
      'Forest District',
      'Management Area',
      'Site Status',
      'BCTS Business Area',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    for (const legend of ['Estimated Load Restriction', 'Estimated Replacement', 'Capital Road']) {
      expect(screen.getByText(legend)).toBeInTheDocument();
    }
    expect(screen.getByText('Designated Maintainer')).toBeInTheDocument();
    expect(screen.getByLabelText('Area')).toBeInTheDocument();
    // The road criteria, as on the other reports: a pick list of LRMOPS's road names, the project
    // and its branch, and a kilometre range.
    expect(screen.getByRole('combobox', { name: /Forest Service Road/ })).toBeInTheDocument();
    for (const label of ['Project File ID#', 'Br.']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByText('Kilometres')).toBeInTheDocument();
    expect(screen.queryByText('Sort By')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
  });

  it('asks for each year as yyyy, beside its box once left, and runs nothing until fixed', async () => {
    renderPage();

    type('loadRestrictionYearStart', '30');
    expect(screen.queryByText(YEAR_MESSAGE)).not.toBeInTheDocument();
    fireEvent.blur(byId('loadRestrictionYearStart'));
    expect(screen.getByText(YEAR_MESSAGE)).toBeInTheDocument();

    type('replacementYearEnd', '20x5');
    fireEvent.click(byId('run-PDF'));

    expect(await screen.findAllByText(YEAR_MESSAGE)).toHaveLength(2);
    expect(reportApi.replacementStructuresSummary).not.toHaveBeenCalled();
  });

  it('asks for kilometres as a number, and sends the road criteria with the report', async () => {
    renderPage();

    type('kiloStart', 'ten');
    fireEvent.blur(byId('kiloStart'));
    expect(screen.getByText('Kilometres must be a number, e.g. 12.5')).toBeInTheDocument();
    fireEvent.click(byId('run-PDF'));
    expect(reportApi.replacementStructuresSummary).not.toHaveBeenCalled();

    type('kiloStart', '5');
    type('kiloEnd', '12.5');
    type('forestFileId', 'R00123');
    type('roadSectionId', '01');
    fireEvent.click(byId('run-PDF'));

    await waitFor(() => expect(saveFile).toHaveBeenCalled());
    expect(reportApi.replacementStructuresSummary).toHaveBeenCalledWith(
      expect.objectContaining({
        kiloStart: '5',
        kiloEnd: '12.5',
        forestFileId: 'R00123',
        roadSectionId: '01',
      }),
      'PDF',
    );
  });

  it.each(['PDF', 'CSV'] as const)(
    'fetches the %s for the criteria and saves it under its name, dated today',
    async (format) => {
      renderPage();
      type('loadRestrictionYearStart', '2026');
      type('replacementYearEnd', '2030');

      fireEvent.click(byId(`run-${format}`));

      await waitFor(() => expect(saveFile).toHaveBeenCalled());
      expect(reportApi.replacementStructuresSummary).toHaveBeenCalledWith(
        expect.objectContaining({ loadRestrictionYearStart: '2026', replacementYearEnd: '2030' }),
        format,
      );
      expect(saveFile.mock.calls[0][1]).toMatch(
        new RegExp(
          `^ReplacementStructuresSummaryReport_\\d{4}-\\d{2}-\\d{2}\\.${format.toLowerCase()}$`,
        ),
      );
    },
  );

  it('says so when the PDF could not be produced, and saves nothing', async () => {
    reportApi.replacementStructuresSummary.mockRejectedValue(new Error('down'));
    renderPage();

    fireEvent.click(byId('run-PDF'));

    await waitFor(() =>
      expect(display).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', title: 'The PDF could not be produced' }),
      ),
    );
    expect(saveFile).not.toHaveBeenCalled();
  });

  it("loads the districts' management areas, and drops the areas when a district is removed", async () => {
    renderPage();
    await waitFor(
      async () =>
        expect(await multiSelectOptions('replacement-structures-summary-orgUnit')).toHaveLength(2),
      { timeout: 5000 },
    );
    await toggleMultiSelect('replacement-structures-summary-orgUnit', 'DPG - Prince George');
    await waitFor(
      async () =>
        expect(
          await multiSelectOptions('replacement-structures-summary-managementOrgUnit'),
        ).toEqual(['MA - Area of 1']),
      // Each try opens and closes the list; under a full run's load, more than the default second.
      { timeout: 5000 },
    );
    await toggleMultiSelect('replacement-structures-summary-managementOrgUnit', 'MA - Area of 1');

    // Adding a district keeps the area: it still belongs to a district chosen.
    await toggleMultiSelect('replacement-structures-summary-orgUnit', 'DMH - 100 Mile House');
    fireEvent.click(byId('run-PDF'));
    await waitFor(() =>
      expect(reportApi.replacementStructuresSummary).toHaveBeenLastCalledWith(
        expect.objectContaining({ orgUnit: ['1', '2'], managementOrgUnit: ['10'] }),
        'PDF',
      ),
    );

    // Removing one drops it: the area may be the removed district's, invisible in the list.
    await toggleMultiSelect('replacement-structures-summary-orgUnit', 'DPG - Prince George');
    fireEvent.click(byId('run-PDF'));
    await waitFor(() =>
      expect(reportApi.replacementStructuresSummary).toHaveBeenLastCalledWith(
        expect.objectContaining({ orgUnit: ['2'], managementOrgUnit: [] }),
        'PDF',
      ),
    );
  });

  it('narrows the districts to the Area picked, drops one outside it, and sends the Area', async () => {
    api.getAreas.mockResolvedValue([
      { orgUnitNo: '1833', orgUnitCode: 'NOR', orgUnitName: 'Northern', districts: ['1'] },
      { orgUnitNo: '1834', orgUnitCode: 'SOU', orgUnitName: 'Southern', districts: ['2'] },
    ]);
    renderPage();
    await waitFor(
      async () =>
        expect(await multiSelectOptions('replacement-structures-summary-orgUnit')).toHaveLength(2),
      { timeout: 5000 },
    );
    await toggleMultiSelect(
      'replacement-structures-summary-orgUnit',
      'DPG - Prince George',
      'DMH - 100 Mile House',
    );
    await waitFor(() => expect(byId('areaOrgUnit')).not.toBeDisabled());
    expect(
      within(byId('areaOrgUnit'))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Any area', 'NOR - Northern', 'SOU - Southern']);

    type('areaOrgUnit', '1833');

    expect(await multiSelectOptions('replacement-structures-summary-orgUnit')).toEqual([
      'DPG - Prince George',
    ]);
    fireEvent.click(byId('run-PDF'));
    await waitFor(() =>
      expect(reportApi.replacementStructuresSummary).toHaveBeenLastCalledWith(
        expect.objectContaining({ areaOrgUnit: '1833', orgUnit: ['1'] }),
        'PDF',
      ),
    );

    // Any area offers every district again; the one dropped stays dropped.
    type('areaOrgUnit', '');
    expect(await multiSelectOptions('replacement-structures-summary-orgUnit')).toHaveLength(2);
    expect(await multiSelectSelected('replacement-structures-summary-orgUnit')).toEqual([
      'DPG - Prince George',
    ]);
  });

  it('keeps the criteria for the tab, and Clear forgets them', async () => {
    const { unmount } = renderPage();
    await waitFor(
      async () =>
        expect(await multiSelectOptions('replacement-structures-summary-orgUnit')).toHaveLength(2),
      { timeout: 5000 },
    );
    await toggleMultiSelect('replacement-structures-summary-orgUnit', 'DPG - Prince George');
    type('replacementYearStart', '2027');
    fireEvent.click(byId('capitalRoad'));
    unmount();

    renderPage();

    expect(byId('replacementYearStart')).toHaveValue('2027');
    // The box names its picks once the districts have loaded; only then can the list be opened.
    await waitFor(() =>
      expect(multiSelectText('replacement-structures-summary-orgUnit')).toContain(
        'DPG - Prince George',
      ),
    );
    expect(await multiSelectSelected('replacement-structures-summary-orgUnit')).toEqual([
      'DPG - Prince George',
    ]);
    expect(byId('capitalRoad')).toBeChecked();
    const saved = JSON.parse(
      sessionStorage.getItem(REPLACEMENT_STRUCTURES_SUMMARY_STATE_KEY) ?? '{}',
    );
    expect(saved).toMatchObject({
      orgUnit: ['1'],
      replacementYearStart: '2027',
      capitalRoad: true,
    });

    fireEvent.click(byId('reset'));

    expect(byId('replacementYearStart')).toHaveValue('');
    expect(byId('capitalRoad')).not.toBeChecked();
  });
});
