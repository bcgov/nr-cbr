import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import StructureSearchPage from './index';

import { multiSelectOptions, multiSelectText, toggleMultiSelect } from '@/config/tests/multiSelect';

/** The order a search asks for while no header is chosen: the visible default. */
const DEFAULT_ORDER = [{ column: 'STRUCTURE_NAME', direction: 'ASC' }];

const api = vi.hoisted(() => ({
  getStructureTypeClassCodes: vi.fn(),
  getSuperstructureTypeCodes: vi.fn(),
  getStructureCurbTypeCodes: vi.fn(),
  getCulvertTypeCodes: vi.fn(),
  getSiteStatusCodes: vi.fn(),
  getSiteTypeCodes: vi.fn(),
  getSpecialAccessCodes: vi.fn(),
  getSpecialEquipmentCodes: vi.fn(),
  getAllBuiltByCodes: vi.fn(),
  getForestDistricts: vi.fn(),
  getBusinessAreas: vi.fn(),
  getManagementAreas: vi.fn(),
}));

const authorization = vi.hoisted(() => ({ canEdit: false, canDelete: false }));
vi.mock('@/hooks/useAuthorization', () => ({
  useAuthorization: () => authorization,
}));

vi.mock('@/context/pageTitle/usePageTitle', () => ({
  usePageTitle: () => ({ setPageTitle: vi.fn(), pageTitle: '' }),
}));

// Mocked at the service rather than the hook, so the query key and the error branch are exercised.
const structureSearchApi = vi.hoisted(() => ({
  searchStructures: vi.fn(),
  archiveStructures: vi.fn(),
  unarchiveStructures: vi.fn(),
  deleteStructure: vi.fn(),
}));
const clientApi = vi.hoisted(() => ({ searchClients: vi.fn(), clientLocations: vi.fn() }));

vi.mock('@/services/APIs', () => ({
  default: { configuration: api, structureSearch: structureSearchApi, client: clientApi },
}));

const renderPage = (canEdit = false, canDelete = false, url = '/inventory/structure-search') => {
  authorization.canEdit = canEdit;
  authorization.canDelete = canDelete;
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[url]}>
        <StructureSearchPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

const emptyPage = (pageSize = 20) => ({
  content: [],
  totalElements: 0,
  totalPages: 0,
  pageNumber: 0,
  pageSize,
});

const structure = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  structureName: `B${id}`,
  siteId: '12345',
  orgUnitCode: 'DPG',
  orgUnitName: 'Prince George Natural Resource District',
  forestServiceRoad: 'Bowron FSR',
  kilometres: '12.50',
  crossingName: 'Deadman Creek',
  structureTypeClass: 'PB - Permanent Bridge',
  forestFileId: 'R00123',
  roadSectionId: '01',
  clientNumber: '00001012',
  clientLocationCode: '01',
  clientName: 'CANFOR CORPORATION',
  ...overrides,
});

const search = () => fireEvent.click(screen.getByTestId('structure-search-submit'));

const searchAndWait = async () => {
  search();
  // The table, or the empty state when nothing matched.
  await waitFor(() => {
    expect(
      screen.queryByTestId('structure-search-results') ??
        screen.queryByTestId('structure-search-empty'),
    ).toBeInTheDocument();
  });
};

/** The criteria the page sent on the most recent search. */
const sentCriteria = () => structureSearchApi.searchStructures.mock.calls.at(-1)?.[0];

beforeEach(() => {
  Object.values(api).forEach((fn) => {
    fn.mockReset();
    fn.mockResolvedValue([]);
  });
  structureSearchApi.searchStructures.mockReset();
  structureSearchApi.searchStructures.mockResolvedValue(emptyPage());
  structureSearchApi.archiveStructures.mockReset();
  structureSearchApi.archiveStructures.mockResolvedValue({ archivedCount: 0 });
  structureSearchApi.deleteStructure.mockReset();
  structureSearchApi.deleteStructure.mockResolvedValue(undefined);
  structureSearchApi.unarchiveStructures.mockReset();
  structureSearchApi.unarchiveStructures.mockResolvedValue({ unarchivedCount: 0 });
  // The page keeps its search for the tab; without this one test's search greets the next.
  sessionStorage.clear();
  clientApi.searchClients.mockReset();
  clientApi.searchClients.mockResolvedValue([]);
  clientApi.clientLocations.mockReset();
  clientApi.clientLocations.mockResolvedValue([]);
});

/** Opens the filters behind Show more filters. */
const showMore = () => fireEvent.click(screen.getByTestId('structure-search-more'));

describe('StructureSearchPage — criteria form', () => {
  it('offers every criterion the legacy form does, bar User Kilometres', () => {
    renderPage();
    showMore();

    for (const field of [
      'structureName',
      'downrated',
      'structureTypeClassCode',
      'portableStructure',
      'superstructureTypeCode',
      'structureCurbTypeCode',
      'culvertTypeCode',
      'incomplete',
      'siteId',
      'siteStatusCode',
      'forestFileId',
      'roadSectionId',
      'siteTypeCode',
      'forestServiceRoad',
      'kiloStart',
      'kiloEnd',
      'crossingName',
      'orgUnit',
      'includeArchived',
      'managementOrgUnit',
      // Not on legacy's form: added on request, as on the reports.
      'businessAreaOrgUnit',
      'maintainer',
      'clientLocationCode',
      'loadRestrictionYearStart',
      'loadRestrictionYearEnd',
      'replacementYearStart',
      'replacementYearEnd',
      'closureYearStart',
      'closureYearEnd',
      'yearBuiltStart',
      'yearBuiltEnd',
      'specialAccessCode',
      'specialEquipmentCode',
      // Not on legacy's form: added on request.
      'builtByCode',
    ]) {
      expect(screen.getByTestId(`structure-search-${field}`)).toBeInTheDocument();
    }
    // Dropped from Site Search, so dropped here too; the backend still accepts it.
    expect(screen.queryByTestId('structure-search-userKmStart')).not.toBeInTheDocument();
  });

  it('is no longer badged as under construction', () => {
    renderPage();

    expect(screen.queryByText('Under construction')).not.toBeInTheDocument();
  });

  it('labels the fields in sentence case, the yes/no filters as checkboxes', () => {
    renderPage();
    showMore();

    expect(screen.getByLabelText('Structure #')).toBeInTheDocument();
    // A multi-select: its label names a list box rather than a form control.
    expect(screen.getByText('Type/class')).toBeInTheDocument();
    for (const name of [
      'Downrated structure',
      'Portable structure',
      'Incomplete data',
      'Include archived structures',
    ]) {
      expect(screen.getByRole('checkbox', { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole('switch')).toBeNull();
    for (const legend of [
      'Year superstructure installed',
      'Estimated load restriction',
      'Estimated replacement',
      'Estimated closure',
    ]) {
      expect(screen.getByRole('group', { name: legend })).toBeInTheDocument();
    }
  });

  it('has no breadcrumb, and says what the page is for', () => {
    renderPage();

    expect(screen.getByText('Find a structure and open its record')).toBeInTheDocument();
    expect(document.querySelector('.cds--breadcrumb')).toBeNull();
  });

  it('leaves archived structures out by default', () => {
    renderPage();

    expect(screen.getByRole('checkbox', { name: 'Include archived structures' })).not.toBeChecked();
  });

  it('validates a year bound beside its box, and does not search', async () => {
    renderPage();
    showMore();

    fireEvent.change(screen.getByTestId('structure-search-closureYearStart'), {
      target: { value: '30' },
    });
    search();

    expect(await screen.findByText('Enter a year as yyyy, e.g. 2030')).toBeInTheDocument();
    expect(screen.getByTestId('structure-search-closureYearStart')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByTestId('structure-search-closureYearEnd')).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(structureSearchApi.searchStructures).not.toHaveBeenCalled();
  });

  it('refuses a year range that ends before it starts, on the "To" box', async () => {
    renderPage();
    showMore();
    fireEvent.change(screen.getByTestId('structure-search-closureYearStart'), {
      target: { value: '2040' },
    });
    fireEvent.change(screen.getByTestId('structure-search-closureYearEnd'), {
      target: { value: '2030' },
    });

    search();

    expect(await screen.findByText('Must be on or after the From year')).toBeInTheDocument();
    expect(screen.getByTestId('structure-search-closureYearEnd')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(structureSearchApi.searchStructures).not.toHaveBeenCalled();
  });

  it('refuses a kilometre range that ends before it starts', async () => {
    renderPage();
    fireEvent.change(screen.getByTestId('structure-search-kiloStart'), { target: { value: '9' } });
    fireEvent.change(screen.getByTestId('structure-search-kiloEnd'), { target: { value: '1' } });

    search();

    expect(await screen.findByText('Must be on or after Kilometres from')).toBeInTheDocument();
    expect(structureSearchApi.searchStructures).not.toHaveBeenCalled();
  });

  it('validates a kilometre bound beside its box', async () => {
    renderPage();

    fireEvent.change(screen.getByTestId('structure-search-kiloEnd'), { target: { value: 'x' } });

    expect(await screen.findByText('Kilometres must be a number, e.g. 12.5')).toBeInTheDocument();
  });

  it('names each year box within its range, for a screen reader', () => {
    renderPage();
    showMore();

    const closure = screen.getByRole('group', { name: 'Estimated closure' });
    expect(within(closure).getByLabelText('From')).toBe(
      screen.getByTestId('structure-search-closureYearStart'),
    );
    expect(within(closure).getByLabelText('To')).toBe(
      screen.getByTestId('structure-search-closureYearEnd'),
    );
    expect(screen.getByLabelText('Kilometres from')).toBe(
      screen.getByTestId('structure-search-kiloStart'),
    );
  });

  it('clears every criterion at once', () => {
    renderPage();
    const name = screen.getByTestId('structure-search-structureName');
    fireEvent.change(name, { target: { value: 'B100' } });
    showMore();
    const downrated = screen.getByRole('checkbox', { name: 'Downrated structure' });
    fireEvent.click(downrated);

    fireEvent.click(screen.getByTestId('structure-search-reset'));

    expect(name).toHaveValue('');
    expect(downrated).not.toBeChecked();
  });
});

describe('StructureSearchPage — Show more filters', () => {
  it('is closed by default, and says how many hidden filters have a value', () => {
    renderPage();
    const more = screen.getByTestId('structure-search-more');
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(more).toHaveTextContent('Show more filters');
    expect(screen.queryByTestId('structure-search-closureYearStart')).toBeNull();

    showMore();
    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(more).toHaveTextContent('Hide more filters');
    // A range counts once, one year or two.
    fireEvent.change(screen.getByTestId('structure-search-closureYearStart'), {
      target: { value: '2030' },
    });
    fireEvent.change(screen.getByTestId('structure-search-closureYearEnd'), {
      target: { value: '2040' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Portable structure' }));
    // Open: no number.
    expect(more.textContent?.trim()).toBe('Hide more filters');

    showMore();
    expect(more).toHaveTextContent('Show more filters (2)');
    expect(more).toHaveAccessibleName('Show more filters, 2 filters with values');

    // Clear all sets it back.
    fireEvent.click(screen.getByTestId('structure-search-reset'));
    expect(more.textContent?.trim()).toBe('Show more filters');
  });

  it('opens on a refused Search when the field in error is hidden, and focuses it', async () => {
    renderPage();
    showMore();
    fireEvent.change(screen.getByTestId('structure-search-yearBuiltStart'), {
      target: { value: '19' },
    });
    showMore();
    expect(screen.queryByTestId('structure-search-yearBuiltStart')).toBeNull();

    search();

    await waitFor(() =>
      expect(screen.getByTestId('structure-search-yearBuiltStart')).toHaveFocus(),
    );
    expect(screen.getByTestId('structure-search-more')).toHaveAttribute('aria-expanded', 'true');
    expect(structureSearchApi.searchStructures).not.toHaveBeenCalled();
  });
});

describe('StructureSearchPage — searching', () => {
  it('shows no results table until a search is run', () => {
    renderPage();

    expect(screen.queryByTestId('structure-search-results')).not.toBeInTheDocument();
  });

  it('opens already searched for a site when Site Detail sends one', async () => {
    // Display Structures on a site with several structures, as legacy's `location=site` does.
    renderPage(false, false, '/inventory/structure-search?siteId=BOWRON-001');

    await waitFor(() =>
      expect(structureSearchApi.searchStructures).toHaveBeenCalledWith(
        expect.objectContaining({ siteId: 'BOWRON-001' }),
        expect.anything(),
        expect.anything(),
        DEFAULT_ORDER,
      ),
    );
    expect(screen.getByTestId('structure-search-siteId')).toHaveValue('BOWRON-001');
  });

  it('does not search while the user is still typing', () => {
    renderPage();

    fireEvent.change(screen.getByTestId('structure-search-structureName'), {
      target: { value: 'B100' },
    });

    expect(structureSearchApi.searchStructures).not.toHaveBeenCalled();
  });

  it('sends the criteria the user submitted, toggles and years included', async () => {
    renderPage();
    fireEvent.change(screen.getByTestId('structure-search-structureName'), {
      target: { value: 'B100' },
    });
    showMore();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Downrated structure' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include archived structures' }));
    fireEvent.change(screen.getByTestId('structure-search-replacementYearStart'), {
      target: { value: '2030' },
    });

    await searchAndWait();

    expect(structureSearchApi.searchStructures).toHaveBeenCalledWith(
      expect.objectContaining({
        structureName: 'B100',
        downrated: true,
        includeArchived: true,
        replacementYearStart: '2030',
      }),
      0,
      20,
      DEFAULT_ORDER,
    );
  });

  it('shows the empty state, not an empty table, when nothing matched', async () => {
    renderPage();

    await searchAndWait();

    expect(screen.getByTestId('structure-search-empty')).toMatchTextContent(
      /No results found\s*No records match your search criteria\. Try adjusting your filters and searching again\./,
    );
    expect(screen.queryByTestId('structure-search-results')).toBeNull();
    expect(screen.queryByTestId('structure-search-pagination')).toBeNull();
  });

  it('says so when the search fails, rather than showing an empty table', async () => {
    structureSearchApi.searchStructures.mockRejectedValue(new Error('boom'));
    renderPage();

    search();

    const error = await screen.findByTestId('structure-search-error');
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toMatchTextContent(
      /Structure search unavailable\s*Unable to retrieve structure search results\. Try again\./,
    );
    expect(screen.queryByTestId('structure-search-empty')).not.toBeInTheDocument();
  });

  it('asks for the next page zero-based, and goes back to page one on a new search', async () => {
    structureSearchApi.searchStructures.mockResolvedValue({
      ...emptyPage(),
      content: [structure('1')],
      totalElements: 45,
      totalPages: 3,
    });
    renderPage();
    await searchAndWait();

    fireEvent.click(screen.getByRole('button', { name: /next page/i }));
    await waitFor(() => {
      expect(structureSearchApi.searchStructures).toHaveBeenLastCalledWith(
        expect.anything(),
        1,
        20,
        DEFAULT_ORDER,
      );
    });

    search();
    await waitFor(() => {
      expect(structureSearchApi.searchStructures).toHaveBeenLastCalledWith(
        expect.anything(),
        0,
        20,
        DEFAULT_ORDER,
      );
    });
  });
});

describe('StructureSearchPage — results', () => {
  beforeEach(() =>
    structureSearchApi.searchStructures.mockResolvedValue({
      ...emptyPage(),
      content: [structure('7')],
      totalElements: 1,
      totalPages: 1,
    }),
  );

  it('renders the legacy columns, with one Maintainer column', async () => {
    renderPage();
    await searchAndWait();

    // A sortable header also carries text only a screen reader hears, so the visible label is read.
    const headers = within(screen.getByTestId('structure-search-results'))
      .getAllByRole('columnheader')
      .map(
        (cell) => cell.querySelector('.cds--table-header-label')?.textContent ?? cell.textContent,
      );
    expect(headers).toEqual([
      'Structure #',
      'Site #',
      'District code',
      'Forest Service Road',
      'KM',
      'Crossing Name',
      'Type/Class',
      'Project File ID#-Br.',
      'Maintainer',
    ]);
  });

  it('keeps every header on one line', async () => {
    renderPage(true);
    await searchAndWait();

    for (const header of within(screen.getByTestId('structure-search-results')).getAllByRole(
      'columnheader',
    )) {
      const label = header.querySelector('.cds--table-header-label') ?? header;
      expect(getComputedStyle(label).whiteSpace).toBe('nowrap');
    }
  });

  it('renders a row as the server returned it', async () => {
    structureSearchApi.searchStructures.mockResolvedValue({
      ...emptyPage(),
      content: [structure('7')],
      totalElements: 1,
      totalPages: 1,
    });
    renderPage();
    await searchAndWait();

    const row = within(screen.getByTestId('structure-row-7'));
    expect(row.getByText('B7')).toBeInTheDocument();
    // The district's code alone.
    expect(row.getByText('DPG')).toBeInTheDocument();
    expect(row.getByText('PB - Permanent Bridge')).toBeInTheDocument();
    expect(row.getByText('R00123-01')).toBeInTheDocument();
    expect(row.getByText('00001012-01 CANFOR CORPORATION')).toBeInTheDocument();
    expect(screen.getByText('Structures — 1 match')).toBeInTheDocument();
  });

  it('links the structure and the site to their detail pages', async () => {
    structureSearchApi.searchStructures.mockResolvedValue({
      ...emptyPage(),
      content: [structure('7')],
      totalElements: 1,
      totalPages: 1,
    });
    renderPage();
    await searchAndWait();

    // A link within CBR: a real href, so middle-click opens a new tab; no Launch icon.
    const site = screen.getByRole('link', { name: '12345' });
    expect(site).toHaveAttribute('href', '/inventory/site/12345');
    expect(site).not.toHaveAttribute('target');
    expect(site.querySelector('svg')).toBeNull();
    // By id, not by name: CROSSING_STRUCTURE_ID is the key, and a name is not unique.
    expect(screen.getByRole('link', { name: 'B7' })).toHaveAttribute(
      'href',
      '/inventory/structure/7',
    );
  });

  it('shows "—" in the maintainer cell for a site with no maintainer', async () => {
    structureSearchApi.searchStructures.mockResolvedValue({
      ...emptyPage(),
      content: [structure('7', { clientNumber: '', clientLocationCode: '', clientName: '' })],
      totalElements: 1,
      totalPages: 1,
    });
    renderPage();
    await searchAndWait();

    const cells = within(screen.getByTestId('structure-row-7')).getAllByRole('cell');
    expect(cells.at(-1)).toMatchTextContent(/^—$/);
  });
});

describe('StructureSearchPage — the dropdowns come from the server', () => {
  it('fills the structure lists from their own lookups', async () => {
    api.getSuperstructureTypeCodes.mockResolvedValue([{ code: 'STL', description: 'Steel' }]);
    api.getStructureCurbTypeCodes.mockResolvedValue([{ code: 'TMB', description: 'Timber' }]);
    api.getCulvertTypeCodes.mockResolvedValue([{ code: 'CSP', description: 'Corrugated' }]);
    api.getSpecialEquipmentCodes.mockResolvedValue([{ code: 'CRN', description: 'Crane' }]);
    renderPage();
    showMore();

    await waitFor(async () => {
      expect(await multiSelectOptions('structure-search-superstructureTypeCode')).toEqual([
        'STL - Steel',
      ]);
    });
    expect(screen.getByTestId('structure-search-structureCurbTypeCode')).toMatchTextContent(
      'TMB - Timber',
    );
    expect(await multiSelectOptions('structure-search-culvertTypeCode')).toEqual([
      'CSP - Corrugated',
    ]);
    expect(screen.getByTestId('structure-search-specialEquipmentCode')).toMatchTextContent(
      'CRN - Crane',
    );
  });

  it('offers Built For from its lookup, set to All until chosen, and searches on it', async () => {
    // Expired codes too: a structure saved with one can still be found.
    api.getAllBuiltByCodes.mockResolvedValue([
      { code: 'LIC', description: 'Licensee' },
      { code: 'OLD', description: 'Expired owner' },
    ]);
    renderPage();
    showMore();
    const builtFor = screen.getByTestId('structure-search-builtByCode');
    await waitFor(() =>
      expect(builtFor).toMatchTextContent(/All\s*LIC - Licensee\s*OLD - Expired owner/),
    );
    expect(builtFor).toHaveValue('');

    await searchAndWait();
    expect(sentCriteria()).toEqual(expect.objectContaining({ builtByCode: '' }));

    fireEvent.change(builtFor, { target: { value: 'LIC' } });
    search();
    await waitFor(() =>
      expect(sentCriteria()).toEqual(expect.objectContaining({ builtByCode: 'LIC' })),
    );
  });

  it('offers BCTS Business Area from its lookup, All until chosen, and searches on it', async () => {
    api.getBusinessAreas.mockResolvedValue([
      { orgUnitNo: '1773', orgUnitCode: 'TCH', orgUnitName: 'Chinook' },
    ]);
    renderPage();
    expect(multiSelectText('structure-search-businessAreaOrgUnit')).toContain('All');
    await waitFor(async () => {
      // In name order, "Is null" (structures held by no business area) among them.
      expect(await multiSelectOptions('structure-search-businessAreaOrgUnit')).toEqual([
        'TCH - Chinook',
        'Is null',
      ]);
    });

    await toggleMultiSelect('structure-search-businessAreaOrgUnit', 'TCH - Chinook');
    search();
    await waitFor(() =>
      expect(sentCriteria()).toEqual(expect.objectContaining({ businessAreaOrgUnit: ['1773'] })),
    );

    // The server reads NONE as "no business area".
    await toggleMultiSelect('structure-search-businessAreaOrgUnit', 'Is null');
    search();
    await waitFor(() =>
      expect(sentCriteria()).toEqual(
        expect.objectContaining({ businessAreaOrgUnit: ['NONE', '1773'] }),
      ),
    );
  });

  it('says some filters are missing when a lookup fails, and still searches', async () => {
    api.getCulvertTypeCodes.mockRejectedValue(new Error('boom'));
    renderPage();

    expect(await screen.findByTestId('structure-search-codes-error')).toBeInTheDocument();
    await searchAndWait();
  });

  it('clears the chosen management areas when a district is removed', async () => {
    api.getForestDistricts.mockResolvedValue([
      { orgUnitNo: '18', orgUnitCode: 'DPG', orgUnitName: 'Prince George' },
      { orgUnitNo: '21', orgUnitCode: 'DKA', orgUnitName: 'Thompson Rivers' },
    ]);
    api.getManagementAreas.mockResolvedValue([
      { orgUnitNo: '26', orgUnitCode: 'DRV', orgUnitName: 'Robson Valley' },
    ]);
    renderPage();
    await waitFor(async () => {
      expect(await multiSelectOptions('structure-search-orgUnit')).toHaveLength(2);
    });
    await toggleMultiSelect('structure-search-orgUnit', 'DPG - Prince George');
    await waitFor(async () => {
      expect(await multiSelectOptions('structure-search-managementOrgUnit')).toEqual([
        'DRV - Robson Valley',
      ]);
    });
    await toggleMultiSelect('structure-search-managementOrgUnit', 'DRV - Robson Valley');

    // Swapping Prince George for Thompson Rivers removes the area's district.
    await toggleMultiSelect(
      'structure-search-orgUnit',
      'DKA - Thompson Rivers',
      'DPG - Prince George',
    );
    search();
    await waitFor(() =>
      expect(sentCriteria()).toEqual(
        expect.objectContaining({ orgUnit: ['21'], managementOrgUnit: [] }),
      ),
    );
  });
});

describe('StructureSearchPage — Designated Maintainer', () => {
  const canfor = {
    clientNumber: '00001012',
    clientLocnCode: '00',
    clientName: 'CANFOR CORPORATION',
    clientLocnName: null,
    city: 'Vancouver',
  };

  const maintainerField = () => screen.getByRole('combobox', { name: 'Designated maintainer' });

  it('searches on the client number once a suggestion is picked', async () => {
    clientApi.searchClients.mockResolvedValue([canfor]);
    renderPage();

    await userEvent.fill(maintainerField(), 'canfor');
    await userEvent.click(await screen.findByText(/CANFOR CORPORATION/));
    await searchAndWait();

    expect(sentCriteria()).toMatchObject({ clientNumber: '00001012', primaryUserName: '' });
  });

  it('asks for a pick when the text is not one, keeps the text, and does not search', async () => {
    renderPage();

    await userEvent.fill(maintainerField(), 'canfor');
    search();

    expect(await screen.findByText('Select a maintainer from the list')).toBeInTheDocument();
    expect(maintainerField()).toHaveValue('canfor');
    await waitFor(() => expect(maintainerField()).toHaveFocus());
    expect(structureSearchApi.searchStructures).not.toHaveBeenCalled();

    // Cleared: the error goes, and Search runs.
    await userEvent.clear(maintainerField());
    search();

    await waitFor(() => expect(structureSearchApi.searchStructures).toHaveBeenCalled());
    expect(screen.queryByText('Select a maintainer from the list')).toBeNull();
  });
});

describe('StructureSearchPage — sorting by a header', () => {
  beforeEach(() =>
    structureSearchApi.searchStructures.mockResolvedValue({
      ...emptyPage(),
      content: [structure('7')],
      totalElements: 1,
      totalPages: 1,
    }),
  );

  // Carbon puts a sortable header's own props on the button inside it, so the test id is the button.
  const sortBy = async (column: string) => {
    fireEvent.click(await screen.findByTestId(`structure-search-sort-${column}`));
    await screen.findByTestId('structure-search-results');
  };

  it('asks the server to sort every match, not the rows on screen', async () => {
    renderPage();
    await searchAndWait();

    await sortBy('TYPE_CLASS');

    await waitFor(() => {
      expect(structureSearchApi.searchStructures).toHaveBeenLastCalledWith(
        expect.anything(),
        0,
        20,
        [{ column: 'TYPE_CLASS', direction: 'ASC' }],
      );
    });
  });

  it("sorts by Forest Service Road on the server, LRMOPS's name looked up for every match", async () => {
    renderPage();
    await searchAndWait();

    await sortBy('FOREST_SERVICE_ROAD');

    await waitFor(() => {
      expect(structureSearchApi.searchStructures).toHaveBeenLastCalledWith(
        expect.anything(),
        0,
        20,
        [{ column: 'FOREST_SERVICE_ROAD', direction: 'ASC' }],
      );
    });
  });

  it('turns the default column descending on its first click, and back on its second', async () => {
    renderPage();
    await searchAndWait();

    await sortBy('STRUCTURE_NAME');
    await waitFor(() => {
      expect(structureSearchApi.searchStructures).toHaveBeenLastCalledWith(
        expect.anything(),
        0,
        20,
        [{ column: 'STRUCTURE_NAME', direction: 'DESC' }],
      );
    });

    await sortBy('STRUCTURE_NAME');
    await waitFor(() => {
      expect(structureSearchApi.searchStructures).toHaveBeenLastCalledWith(
        expect.anything(),
        0,
        20,
        DEFAULT_ORDER,
      );
    });
  });

  it('goes back to page one when the order changes', async () => {
    structureSearchApi.searchStructures.mockResolvedValue({
      ...emptyPage(),
      content: [structure('1')],
      totalElements: 45,
      totalPages: 3,
    });
    renderPage();
    await searchAndWait();
    fireEvent.click(screen.getByLabelText('Next page'));
    await waitFor(() => {
      expect(structureSearchApi.searchStructures).toHaveBeenLastCalledWith(
        expect.anything(),
        1,
        20,
        DEFAULT_ORDER,
      );
    });

    await sortBy('MAINTAINER');

    await waitFor(() => {
      expect(structureSearchApi.searchStructures).toHaveBeenLastCalledWith(
        expect.anything(),
        0,
        20,
        [{ column: 'MAINTAINER', direction: 'ASC' }],
      );
    });
  });

  it('forgets the order on Reset', async () => {
    renderPage();
    await searchAndWait();
    await sortBy('KILOMETRES');

    fireEvent.click(screen.getByTestId('structure-search-reset'));
    await searchAndWait();

    await waitFor(() => {
      expect(structureSearchApi.searchStructures).toHaveBeenLastCalledWith(
        expect.anything(),
        0,
        20,
        DEFAULT_ORDER,
      );
    });
  });
});

describe('StructureSearchPage — row actions', () => {
  const ACTIVE = structure('1', { deleteBlockers: [] });
  const ARCHIVED = structure('2', { archived: true, deleteBlockers: [] });
  const BLOCKED = structure('3', { deleteBlockers: ['inspections', 'repairs'] });

  const showRows = async (canDelete = true) => {
    structureSearchApi.searchStructures.mockResolvedValue({
      ...emptyPage(),
      content: [ACTIVE, ARCHIVED, BLOCKED],
      totalElements: 3,
      totalPages: 1,
    });
    renderPage(false, canDelete);
    await searchAndWait();
  };

  const dialog = () => screen.getByRole('dialog');

  it('offers no Actions column below Level 2, and no checkboxes or batch actions for anyone', async () => {
    await showRows(false);
    const results = screen.getByTestId('structure-search-results');

    expect(within(results).queryByRole('columnheader', { name: 'Actions' })).toBeNull();
    expect(within(results).queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText(/Update Repair Responsibility/i)).toBeNull();
  });

  it('offers Archive on an active row, and Unarchive with the Archived tag on an archived one', async () => {
    await showRows();

    const active = within(screen.getByTestId('structure-row-1'));
    expect(active.getByRole('button', { name: 'Archive structure B1' })).toBeInTheDocument();
    expect(active.queryByText('Archived')).toBeNull();
    expect(active.getByRole('button', { name: 'Delete structure B1' })).toBeInTheDocument();

    const archived = within(screen.getByTestId('structure-row-2'));
    expect(archived.getByText('Archived')).toBeInTheDocument();
    expect(archived.getByRole('button', { name: 'Unarchive structure B2' })).toBeInTheDocument();
    expect(archived.queryByRole('button', { name: /^Archive/ })).toBeNull();
  });

  it('archives a row after asking, and says so above the results', async () => {
    structureSearchApi.archiveStructures.mockResolvedValue({ archivedCount: 1 });
    await showRows();
    const searches = structureSearchApi.searchStructures.mock.calls.length;

    fireEvent.click(screen.getByTestId('structure-archive-1'));
    expect(dialog()).toMatchTextContent(
      /Archive structure B1\?\s*Archived structures only show in Structure search when "Include archived structures" is selected\./,
    );
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Archive' }));

    await waitFor(() => expect(structureSearchApi.archiveStructures).toHaveBeenCalledWith(['1']));
    const notice = await screen.findByTestId('structure-search-notice');
    expect(notice).toMatchTextContent('Structure B1 archived');
    expect(notice).toHaveAttribute('role', 'status');
    // Searched again: the row leaves, or stays tagged when archived ones are listed.
    await waitFor(() =>
      expect(structureSearchApi.searchStructures.mock.calls.length).toBeGreaterThan(searches),
    );
  });

  it('archives nothing when the dialog is cancelled', async () => {
    await showRows();

    fireEvent.click(screen.getByTestId('structure-archive-1'));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));

    expect(structureSearchApi.archiveStructures).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it("reports a failed archive above the results, with the server's reason", async () => {
    structureSearchApi.archiveStructures.mockRejectedValue({
      body: { detail: 'The structure could not be archived just now.' },
    });
    await showRows();

    fireEvent.click(screen.getByTestId('structure-archive-1'));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Archive' }));

    const notice = await screen.findByTestId('structure-search-notice');
    expect(notice).toHaveAttribute('role', 'alert');
    expect(notice).toMatchTextContent(
      /Structure B1 was not archived\s*The structure could not be archived just now\./,
    );
  });

  it('unarchives an archived row after asking, with a primary button, not a danger one', async () => {
    structureSearchApi.unarchiveStructures.mockResolvedValue({ unarchivedCount: 1 });
    await showRows();

    fireEvent.click(screen.getByTestId('structure-unarchive-2'));
    expect(dialog()).toMatchTextContent(
      /Unarchive structure B2\?\s*It will show in Structure search again\./,
    );
    const confirm = within(dialog()).getByRole('button', { name: 'Unarchive' });
    expect(confirm).toHaveClass('cds--btn--primary');
    fireEvent.click(confirm);

    await waitFor(() => expect(structureSearchApi.unarchiveStructures).toHaveBeenCalledWith(['2']));
    expect(await screen.findByTestId('structure-search-notice')).toMatchTextContent(
      'Structure B2 unarchived',
    );
  });

  it('deletes a row after asking, and says so above the results', async () => {
    structureSearchApi.deleteStructure.mockResolvedValue(undefined);
    await showRows();

    fireEvent.click(screen.getByTestId('structure-delete-1'));
    expect(dialog()).toMatchTextContent(/Delete structure B1\?\s*This action cannot be undone\./);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(structureSearchApi.deleteStructure).toHaveBeenCalledWith('1'));
    expect(await screen.findByTestId('structure-search-notice')).toMatchTextContent(
      'Structure B1 deleted',
    );
  });

  it('says why a row cannot be deleted, with only a Close button, and sends nothing', async () => {
    await showRows();

    fireEvent.click(screen.getByTestId('structure-delete-3'));

    expect(dialog()).toMatchTextContent(
      /Delete structure B3\?\s*Structure B3 has inspections and repairs and cannot be deleted\./,
    );
    expect(within(dialog()).queryByRole('button', { name: 'Delete' })).toBeNull();
    // The footer's Close, beside Carbon's own close icon of the same name.
    const close = within(dialog()).getAllByRole('button', { name: 'Close' });
    fireEvent.click(close.at(-1)!);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(structureSearchApi.deleteStructure).not.toHaveBeenCalled();
  });

  it("reports a refused delete with the server's sentence, and clears it on the next search", async () => {
    structureSearchApi.deleteStructure.mockRejectedValue({
      body: { detail: 'Structure B1 has inspections and cannot be deleted.' },
    });
    await showRows();

    fireEvent.click(screen.getByTestId('structure-delete-1'));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByTestId('structure-search-notice')).toMatchTextContent(
      /Structure B1 was not deleted\s*Structure B1 has inspections and cannot be deleted\./,
    );
    await searchAndWait();
    expect(screen.queryByTestId('structure-search-notice')).toBeNull();
  });
});

describe('StructureSearchPage — coming back to the search', () => {
  const searchFor = async (name: string) => {
    fireEvent.change(screen.getByTestId('structure-search-structureName'), {
      target: { value: name },
    });
    await searchAndWait();
  };

  it('finds the last search as it was left, results included', async () => {
    // Open a structure from the results, then return by the breadcrumb or the side nav.
    const first = renderPage();
    await searchFor('B100');
    first.unmount();
    structureSearchApi.searchStructures.mockClear();

    renderPage();

    expect(screen.getByTestId('structure-search-structureName')).toHaveValue('B100');
    await waitFor(() => {
      expect(structureSearchApi.searchStructures).toHaveBeenCalledWith(
        expect.objectContaining({ structureName: 'B100' }),
        0,
        20,
        DEFAULT_ORDER,
      );
    });
  });

  it('forgets it on Reset', async () => {
    const first = renderPage();
    await searchFor('B100');
    fireEvent.click(screen.getByTestId('structure-search-reset'));
    first.unmount();

    renderPage();

    expect(screen.getByTestId('structure-search-structureName')).toHaveValue('');
    expect(screen.queryByTestId('structure-search-results')).not.toBeInTheDocument();
  });

  it('runs the site Site Detail sent rather than the kept search', async () => {
    const first = renderPage();
    await searchFor('B100');
    first.unmount();

    renderPage(false, false, '/inventory/structure-search?siteId=BOWRON-001');

    expect(screen.getByTestId('structure-search-structureName')).toHaveValue('');
    expect(screen.getByTestId('structure-search-siteId')).toHaveValue('BOWRON-001');
  });

  it('opens blank when what was saved cannot be read', () => {
    sessionStorage.setItem('cbr.structureSearch', '{not json');

    renderPage();

    expect(screen.getByTestId('structure-search-structureName')).toHaveValue('');
    expect(screen.queryByTestId('structure-search-results')).not.toBeInTheDocument();
  });
});
