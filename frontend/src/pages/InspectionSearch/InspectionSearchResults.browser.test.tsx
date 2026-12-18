import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import InspectionSearchResults from './InspectionSearchResults';

import type { InspectionSearchResult } from './types';

/**
 * The results table is tested directly rather than through the page, because the behaviours worth
 * pinning here are properties of a row rather than of the screen around it — the status code, and
 * what the table does with the many columns the server is allowed to leave empty.
 */
const inspection = (overrides: Partial<InspectionSearchResult> = {}): InspectionSearchResult => ({
  id: '4001',
  inspectionDate: '2026-01-31',
  inspectionReportStatusCode: 'SUB',
  inspectionReportStatusDescription: 'Submitted',
  siteAtTimeOfInspection: 'S-00123',
  structureName: 'BR-4471',
  orgUnitCode: 'DPG',
  orgUnitName: 'Prince George Natural Resource District',
  forestServiceRoad: 'Bowron FSR',
  pointOfCommencementDistance: '12.50',
  crossingName: 'Deadman Creek',
  forestFileId: 'R00123',
  roadSectionId: '01',
  ...overrides,
});

const renderTable = (
  results: InspectionSearchResult[],
  { canDelete = false, onDelete = vi.fn(), loading = false } = {},
) => {
  render(
    <MemoryRouter>
      <InspectionSearchResults
        results={results}
        totalItems={results.length}
        loading={loading}
        page={1}
        pageSize={20}
        canDelete={canDelete}
        onPageChange={vi.fn()}
        onDelete={onDelete}
      />
    </MemoryRouter>,
  );
  return onDelete;
};

describe('InspectionSearchResults', () => {
  it('shows every column the legacy table does, in the order the screen arranges them', () => {
    // Order, not just presence — the previous version of this test looped over the names and
    // asserted each was somewhere on the page, so it went on passing when the columns were
    // rearranged. District and road lead, because they are what a reader scans down to find a
    // crossing; the status sits last, beside the Actions column it governs.
    renderTable([inspection()]);

    expect(screen.getAllByRole('columnheader').map((header) => header.textContent?.trim())).toEqual(
      [
        'Id',
        'District code',
        'Forest Service Road',
        'Inspection Date',
        'Site #',
        'Structure Name',
        'KM',
        'Crossing Name',
        'Project File ID#-Br.',
        'Status',
      ],
    );
  });

  it('puts the Actions column after the status, when it is shown at all', () => {
    renderTable([inspection()], { canDelete: true });

    const headers = screen.getAllByRole('columnheader').map((header) => header.textContent?.trim());

    expect(headers).toHaveLength(11);
    expect(headers.at(-2)).toBe('Status');
    expect(headers.at(-1)).toBe('Actions');
  });

  it('prints the date in the application format, yyyy/mm/dd', () => {
    // The app's one date format, through the shared formatter rather than a column's own.
    renderTable([inspection()]);

    expect(screen.getByText('2026/01/31')).toBeInTheDocument();
  });

  it('shows the district by its code alone', () => {
    renderTable([inspection()]);

    expect(screen.getByText('DPG')).toBeInTheDocument();
    expect(screen.queryByText(/Prince George Natural Resource District/)).toBeNull();
  });

  it('links an inspection that lives on the server', () => {
    renderTable([inspection()]);

    expect(screen.getByRole('link', { name: '4001' })).toHaveAttribute('href', '/inspection/4001');
  });

  it('does not link an offline inspection', () => {
    // It is checked out to a field device, so there is nothing on the server to open — legacy prints
    // the bare id for exactly this case.
    renderTable([inspection({ id: '4002', inspectionReportStatusCode: 'OFL' })]);

    expect(screen.queryByRole('link', { name: '4002' })).toBeNull();
    expect(screen.getByText('4002')).toBeInTheDocument();
  });

  it('links the site the structure sat at when the inspection happened', () => {
    // Not the structure's current site: a structure can move, which is what
    // "Include Inspections for Structures at Previous Sites?" exists to find.
    renderTable([inspection()]);

    expect(screen.getByRole('link', { name: 'S-00123' })).toHaveAttribute(
      'href',
      '/inventory/site/S-00123',
    );
  });

  it('offers delete only on an offline row, and only to a role that holds it', () => {
    renderTable(
      [inspection({ id: '4001' }), inspection({ id: '4002', inspectionReportStatusCode: 'OFL' })],
      {
        canDelete: true,
      },
    );

    expect(screen.queryByTestId('inspection-delete-4001')).toBeNull();
    expect(screen.getByTestId('inspection-delete-4002')).toBeInTheDocument();
  });

  it('says Delete beside the icon, as every Actions column does, naming what it deletes', () => {
    renderTable([inspection({ id: '4002', inspectionReportStatusCode: 'OFL' })], {
      canDelete: true,
    });

    expect(screen.getByRole('button', { name: 'Delete offline inspection 4002' })).toBe(
      screen.getByTestId('inspection-delete-4002'),
    );
    expect(screen.getByTestId('inspection-delete-4002').querySelector('svg')).not.toBeNull();
  });

  it('hides the Actions column entirely from a role that cannot delete', () => {
    // The legacy rule: an action you cannot perform is never rendered, not disabled.
    renderTable([inspection({ id: '4002', inspectionReportStatusCode: 'OFL' })], {
      canDelete: false,
    });

    expect(screen.queryByRole('columnheader', { name: 'Actions' })).toBeNull();
    expect(screen.queryByTestId('inspection-delete-4002')).toBeNull();
  });

  it('hands the row back when delete is pressed, rather than deleting it', () => {
    // The confirmation belongs to the page — legacy confirms too, with a window.confirm().
    const onDelete = renderTable([inspection({ id: '4002', inspectionReportStatusCode: 'OFL' })], {
      canDelete: true,
    });

    fireEvent.click(screen.getByTestId('inspection-delete-4002'));

    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: '4002' }));
  });

  it('renders a row whose every optional column is empty', () => {
    // Every field but the id is nullable, and this is what the server sends for a sparse row: a
    // nullable INSPECTION_DATE, a structure with no name, and three left joins that missed. An
    // earlier version of the date formatter took a plain string and called .trim() on it, which
    // turned exactly this row into react-router's "Unexpected Application Error!" screen for the
    // whole application.
    renderTable([
      inspection({
        inspectionDate: null,
        inspectionReportStatusDescription: null,
        structureName: null,
        orgUnitCode: null,
        orgUnitName: null,
        forestServiceRoad: null,
        pointOfCommencementDistance: null,
        crossingName: null,
        forestFileId: null,
        roadSectionId: null,
      }),
    ]);

    // It renders at all, and the columns that do have values still carry them.
    expect(screen.getByTestId('inspection-search-results')).toBeInTheDocument();
    expect(screen.getByText('S-00123')).toBeInTheDocument();
    // The pill falls back to the raw code when the description is missing.
    expect(screen.getByText('SUB')).toBeInTheDocument();
    // Every empty cell shows "—": date, district, road, structure, KM, crossing, project file.
    const row = screen.getByTestId('inspection-row-4001');
    expect(within(row).getAllByText('—')).toHaveLength(7);
  });

  it('shows the surviving half of the project file rather than a stranded hyphen', () => {
    renderTable([inspection({ forestFileId: 'R00123', roadSectionId: null })]);

    expect(screen.getByText('R00123')).toBeInTheDocument();
    expect(screen.queryByText('R00123-')).toBeNull();
  });

  it('shows the empty state, not a table, when nothing matched', () => {
    renderTable([]);

    expect(screen.getByTestId('inspection-search-empty')).toMatchTextContent(
      /No results found\s*No records match your search criteria\. Try adjusting your filters and searching again\./,
    );
    expect(screen.queryByTestId('inspection-search-results')).toBeNull();
    expect(screen.queryByTestId('inspection-search-pagination')).toBeNull();
  });

  it('shows a skeleton while a search is running, not an empty table', () => {
    // An empty table mid-search says the search finished and matched nothing, which is a different
    // answer and one the user would act on.
    renderTable([], { loading: true });

    expect(screen.getByTestId('inspection-search-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('inspection-search-empty')).toBeNull();
  });

  it('counts the server total, not the rows on screen', () => {
    render(
      <MemoryRouter>
        <InspectionSearchResults
          results={[inspection()]}
          totalItems={2000}
          page={1}
          pageSize={20}
          canDelete={false}
          onPageChange={vi.fn()}
          onDelete={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Inspections — 2000 matches')).toBeInTheDocument();
  });
});
