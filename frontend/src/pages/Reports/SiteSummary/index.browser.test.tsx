import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SiteSummaryPage, { SITE_SUMMARY_STATE_KEY } from './index';

import { multiSelectOptions, toggleMultiSelect } from '@/config/tests/multiSelect';

const api = vi.hoisted(() => ({
  getSiteStatusCodes: vi.fn(),
  getSiteTypeCodes: vi.fn(),
  getSpecialAccessCodes: vi.fn(),
  getPortableSuperstructureStatusCodes: vi.fn(),
  getStructureInspectionStatusCodes: vi.fn(),
  getAreas: vi.fn(),
  getForestDistricts: vi.fn(),
  getBusinessAreas: vi.fn(),
  getManagementAreas: vi.fn(),
}));
const clientApi = vi.hoisted(() => ({ searchClients: vi.fn(), clientLocations: vi.fn() }));
const reportApi = vi.hoisted(() => ({ siteSummary: vi.fn() }));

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

const renderPage = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/reports/site-summary']}>
        <SiteSummaryPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

const byId = (field: string) => screen.getByTestId(`site-summary-${field}`);
const type = (field: string, value: string) => fireEvent.change(byId(field), { target: { value } });

beforeEach(() => {
  sessionStorage.clear();
  display.mockReset();
  saveFile.mockReset();
  reportApi.siteSummary.mockReset();
  reportApi.siteSummary.mockResolvedValue(new Blob(['Site #']));
  Object.values(api).forEach((fn) => {
    fn.mockReset();
    fn.mockResolvedValue([]);
  });
  api.getSiteStatusCodes.mockResolvedValue([{ code: 'ACT', description: 'Active' }]);
  api.getForestDistricts.mockResolvedValue([
    { orgUnitNo: '1', orgUnitCode: 'DPG', orgUnitName: 'Prince George' },
  ]);
});

describe('SiteSummaryPage', () => {
  it("offers the Site Search criteria the business picked, with the reports' Area", async () => {
    renderPage();

    await waitFor(
      async () =>
        expect(await multiSelectOptions('site-summary-siteStatusCode')).toEqual(['ACT - Active']),
      { timeout: 5000 },
    );
    for (const label of ['Area', 'Project File ID#', 'Br.', 'Inspection Status', 'Site Type']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('combobox', { name: /Forest Service Road/ })).toBeInTheDocument();
    // Multi-selects: their labels name a list box rather than a form control.
    for (const label of [
      'Status',
      'Forest District',
      'Management Area',
      'BCTS Business Area',
      'Special Access Requirements',
      'Designated Maintainer',
      'Incomplete Data?',
      'Capital Road',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    // Left out of the report's criteria.
    for (const label of ['Site #', 'Crossing Name', 'Kilometres', 'Sort By']) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
  });

  it('lays the criteria out as Site Search does, Area heading the districts', () => {
    renderPage();

    const labels = [
      'Status',
      'Project File ID#',
      'Br.',
      'Inspection Status',
      'Forest Service Road',
      'Designated Maintainer',
      'Maintainer Location',
      'Area',
      'Forest District',
      'Management Area',
      'BCTS Business Area',
      'Special Access Requirements',
      'Site Type',
      'Incomplete Data?',
      'Capital Road',
    ];
    const text = screen.getByTestId('site-summary-form').textContent ?? '';
    const positions = labels.map((label) => text.indexOf(label));
    expect(positions).not.toContain(-1);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('runs as CSV or KMZ, no PDF', () => {
    renderPage();

    expect(
      screen.getAllByRole('button', { name: /^Download / }).map((button) => button.textContent),
    ).toEqual(['Download CSV', 'Download KMZ']);
  });

  it.each(['CSV', 'KMZ'] as const)(
    'fetches the %s for the criteria and saves it under its name, dated today',
    async (format) => {
      renderPage();
      await waitFor(
        async () =>
          expect(await multiSelectOptions('site-summary-orgUnit')).toEqual(['DPG - Prince George']),
        { timeout: 5000 },
      );
      await toggleMultiSelect('site-summary-orgUnit', 'DPG - Prince George');
      type('forestFileId', 'R00123');
      fireEvent.click(byId('capitalRoad'));

      fireEvent.click(byId(`run-${format}`));

      await waitFor(() => expect(saveFile).toHaveBeenCalled());
      expect(reportApi.siteSummary).toHaveBeenCalledWith(
        expect.objectContaining({ orgUnit: ['1'], forestFileId: 'R00123', capitalRoad: true }),
        format,
      );
      expect(saveFile.mock.calls[0][1]).toMatch(
        new RegExp(`^SiteSummaryReport_\\d{4}-\\d{2}-\\d{2}\\.${format.toLowerCase()}$`),
      );
    },
  );

  it('does not run while the road or maintainer holds text not picked from its list', async () => {
    // Two characters: too short to look anything up, still not a pick.
    renderPage();
    fireEvent.change(screen.getByRole('combobox', { name: /Forest Service Road/ }), {
      target: { value: 'bi' },
    });

    fireEvent.click(byId('run-CSV'));

    expect(await screen.findByText('Select a road from the list')).toBeInTheDocument();
    expect(reportApi.siteSummary).not.toHaveBeenCalled();
  });

  it('runs with nothing chosen: every site', async () => {
    renderPage();

    fireEvent.click(byId('run-CSV'));

    await waitFor(() =>
      expect(reportApi.siteSummary).toHaveBeenCalledWith(
        expect.objectContaining({ orgUnit: [], siteStatusCode: [] }),
        'CSV',
      ),
    );
  });

  it('says so when the CSV could not be produced, and saves nothing', async () => {
    reportApi.siteSummary.mockRejectedValue(new Error('down'));
    renderPage();

    fireEvent.click(byId('run-CSV'));

    await waitFor(() =>
      expect(display).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', title: 'The CSV could not be produced' }),
      ),
    );
    expect(saveFile).not.toHaveBeenCalled();
  });

  it('keeps the criteria for the tab, and Clear forgets them', () => {
    const { unmount } = renderPage();
    type('forestFileId', 'R00123');
    unmount();

    renderPage();
    expect(byId('forestFileId')).toHaveValue('R00123');
    expect(JSON.parse(sessionStorage.getItem(SITE_SUMMARY_STATE_KEY) ?? '{}')).toMatchObject({
      forestFileId: 'R00123',
    });

    fireEvent.click(byId('reset'));
    expect(byId('forestFileId')).toHaveValue('');
  });
});
