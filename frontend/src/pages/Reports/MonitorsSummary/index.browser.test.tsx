import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import MonitorsSummaryPage, { MONITORS_SUMMARY_STATE_KEY } from './index';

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
  getMonitoringStatusCodes: vi.fn(),
  getAreas: vi.fn(),
  getForestDistricts: vi.fn(),
  getBusinessAreas: vi.fn(),
  getManagementAreas: vi.fn(),
}));
const clientApi = vi.hoisted(() => ({ searchClients: vi.fn(), clientLocations: vi.fn() }));
const reportApi = vi.hoisted(() => ({ monitorsSummary: vi.fn() }));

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
      <MemoryRouter initialEntries={['/reports/monitors-summary']}>
        <MonitorsSummaryPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

const byId = (field: string) => screen.getByTestId(`monitors-summary-${field}`);
const type = (field: string, value: string) => fireEvent.change(byId(field), { target: { value } });

beforeEach(() => {
  sessionStorage.clear();
  display.mockReset();
  saveFile.mockReset();
  reportApi.monitorsSummary.mockReset();
  reportApi.monitorsSummary.mockResolvedValue(new Blob(['%PDF']));
  Object.values(api).forEach((fn) => {
    fn.mockReset();
    fn.mockResolvedValue([]);
  });
  api.getMonitoringStatusCodes.mockResolvedValue([{ code: 'ACT', description: 'Active' }]);
  api.getForestDistricts.mockResolvedValue([
    { orgUnitNo: '1', orgUnitCode: 'DPG', orgUnitName: 'Prince George' },
  ]);
});

describe('MonitorsSummaryPage', () => {
  it("offers legacy's criteria, Area among them, less Road Responsibility, with Site #, Management Area and Kilometres", async () => {
    renderPage();

    await waitFor(
      async () =>
        expect(await multiSelectOptions('monitors-summary-monitoringStatusCode')).toEqual([
          'ACT - Active',
        ]),
      { timeout: 5000 },
    );
    for (const label of ['Structure #', 'Site #', 'Site Type', 'Project File ID#', 'Br.']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    // A pick list of LRMOPS's road names, matched exactly — as on the search screens.
    expect(screen.getByRole('combobox', { name: /Forest Service Road/ })).toBeInTheDocument();
    // Multi-selects: their labels name a list box rather than a form control.
    for (const label of [
      'Site Status',
      'Monitoring Status',
      'Forest District',
      'Management Area',
      'BCTS Business Area',
      'Kilometres',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText('Designated Maintainer')).toBeInTheDocument();
    expect(screen.getByText('Most Recent Inspections Only?')).toBeInTheDocument();
    expect(screen.getByLabelText('Area')).toBeInTheDocument();
    expect(screen.queryByText(/Road Responsibility/)).not.toBeInTheDocument();
  });

  it('asks for kilometres as a number, and sends the new criteria with the report', async () => {
    renderPage();

    fireEvent.change(screen.getByTestId('monitors-summary-kiloStart'), {
      target: { value: 'ten' },
    });
    fireEvent.click(screen.getByTestId('monitors-summary-run-PDF'));
    expect(await screen.findByText('Kilometres must be a number, e.g. 12.5')).toBeInTheDocument();
    expect(reportApi.monitorsSummary).not.toHaveBeenCalled();

    fireEvent.change(screen.getByTestId('monitors-summary-kiloStart'), { target: { value: '5' } });
    fireEvent.change(screen.getByTestId('monitors-summary-siteId'), {
      target: { value: '62-001' },
    });
    fireEvent.click(screen.getByTestId('monitors-summary-run-PDF'));

    await waitFor(() =>
      expect(reportApi.monitorsSummary).toHaveBeenCalledWith(
        expect.objectContaining({ kiloStart: '5', siteId: '62-001', managementOrgUnit: [] }),
        'PDF',
      ),
    );
  });

  it('offers no Sort By, and runs as PDF or CSV', () => {
    renderPage();

    // One order left — legacy's other was by road name, which CBR no longer holds.
    expect(screen.queryByText('Sort By')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
  });

  it.each(['PDF', 'CSV'] as const)(
    'fetches the %s for the criteria and saves it under its name, dated today',
    async (format) => {
      renderPage();
      type('structureName', 'B10');

      fireEvent.click(byId(`run-${format}`));

      await waitFor(() => expect(saveFile).toHaveBeenCalled());
      expect(reportApi.monitorsSummary).toHaveBeenCalledWith(
        expect.objectContaining({ structureName: 'B10' }),
        format,
      );
      expect(saveFile.mock.calls[0][1]).toMatch(
        new RegExp(`^MonitorsSummaryReport_\\d{4}-\\d{2}-\\d{2}\\.${format.toLowerCase()}$`),
      );
    },
  );

  it('says so when the PDF could not be produced, and saves nothing', async () => {
    reportApi.monitorsSummary.mockRejectedValue(new Error('down'));
    renderPage();

    fireEvent.click(byId('run-PDF'));

    await waitFor(() =>
      expect(display).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', title: 'The PDF could not be produced' }),
      ),
    );
    expect(saveFile).not.toHaveBeenCalled();
  });

  it('keeps the criteria for the tab, and Clear forgets them', async () => {
    const { unmount } = renderPage();
    await waitFor(
      async () =>
        expect(await multiSelectOptions('monitors-summary-orgUnit')).toEqual([
          'DPG - Prince George',
        ]),
      { timeout: 5000 },
    );
    type('structureName', 'B10');
    await toggleMultiSelect('monitors-summary-orgUnit', 'DPG - Prince George');
    unmount();

    renderPage();

    expect(byId('structureName')).toHaveValue('B10');
    // The box names its picks once the districts have loaded; only then can the list be opened.
    await waitFor(() =>
      expect(multiSelectText('monitors-summary-orgUnit')).toContain('DPG - Prince George'),
    );
    expect(await multiSelectSelected('monitors-summary-orgUnit')).toEqual(['DPG - Prince George']);
    const saved = JSON.parse(sessionStorage.getItem(MONITORS_SUMMARY_STATE_KEY) ?? '{}');
    expect(saved).toMatchObject({ structureName: 'B10', orgUnit: ['1'], managementOrgUnit: [] });

    fireEvent.click(byId('reset'));

    expect(byId('structureName')).toHaveValue('');
  });
});
