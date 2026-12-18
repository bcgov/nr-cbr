import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import SiteSearchPage from './index';

import type { CodeOption } from '@/types/configuration';

import {
  multiSelectOptions,
  multiSelectSelected,
  multiSelectText,
  toggleMultiSelect,
} from '@/config/tests/multiSelect';

/** The order a search asks for while no header is chosen: the visible default. */
const DEFAULT_ORDER = [{ column: 'SITE_ID', direction: 'ASC' }];

const authorization = vi.hoisted(() => ({ canDelete: false }));
const api = vi.hoisted(() => ({
  getSiteStatusCodes: vi.fn(),
  getStructureInspectionStatusCodes: vi.fn(),
  getSpecialAccessCodes: vi.fn(),
  getSiteTypeCodes: vi.fn(),
  getAreas: vi.fn(),
  getForestDistricts: vi.fn(),
  getManagementAreas: vi.fn(),
  getBusinessAreas: vi.fn(),
}));

vi.mock('@/hooks/useAuthorization', () => ({
  useAuthorization: () => authorization,
}));

// The delete outcome is a toast now, so the page reads the notification context. Mocked rather
// than wrapped in a real NotificationProvider so the assertions are on what the page asked to show,
// not on Carbon's rendering of it — which NotificationProvider's own test already covers.
const display = vi.hoisted(() => vi.fn());
vi.mock('@/context/notification/useNotification', () => ({
  useNotification: () => ({ display }),
}));

vi.mock('@/context/pageTitle/usePageTitle', () => ({
  usePageTitle: () => ({ setPageTitle: vi.fn(), pageTitle: '' }),
}));

// Mocked at the service rather than at the hook, so the query key, the fallback to an empty list
// and the error branch are all exercised by these tests instead of being stubbed past.
const siteSearchApi = vi.hoisted(() => ({ searchSites: vi.fn(), deleteSite: vi.fn() }));
const clientApi = vi.hoisted(() => ({ searchClients: vi.fn(), clientLocations: vi.fn() }));

vi.mock('@/services/APIs', () => ({
  default: { configuration: api, siteSearch: siteSearchApi, client: clientApi },
}));

const renderPage = (canDelete = false) => {
  authorization.canDelete = canDelete;
  // retry: false so a rejected lookup surfaces immediately; the app's own default already disables
  // retries, but a test should not depend on that staying true.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <SiteSearchPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

const statuses: CodeOption[] = [
  { code: 'ACT', description: 'Active' },
  { code: 'DEC', description: 'Decommissioned' },
];

/** An empty page, in the shape the backend returns. */
const emptyPage = (pageSize = 20) => ({
  content: [],
  totalElements: 0,
  totalPages: 0,
  pageNumber: 0,
  pageSize,
});

const site = (id: string) => ({
  id,
  orgUnitCode: 'DPG',
  orgUnitName: 'Prince George Natural Resource District',
  forestServiceRoad: 'Bowron FSR',
  pointOfCommencementDistance: '12.50',
  crossingName: 'Deadman Creek',
  forestFileId: 'R00123',
  roadSectionId: '01',
  crossingSiteStatusCode: 'ACT',
  crossingSiteStatusDescription: 'Active',
});

/** A page holding one site, for the tests that need a table to look at. */
const onePage = () => ({
  ...emptyPage(),
  content: [site('SITE-1')],
  totalElements: 1,
  totalPages: 1,
});

/** Runs a search and waits for the results to land, rather than for the loading skeleton. */
const searchAndWait = async () => {
  search();
  // The table, or the empty state when nothing matched.
  await waitFor(() => {
    expect(
      screen.queryByTestId('site-search-results') ?? screen.queryByTestId('site-search-empty'),
    ).toBeInTheDocument();
  });
};

beforeEach(() => {
  Object.values(api).forEach((fn) => {
    fn.mockReset();
    fn.mockResolvedValue([]);
  });
  siteSearchApi.searchSites.mockReset();
  siteSearchApi.searchSites.mockResolvedValue(emptyPage());
  siteSearchApi.deleteSite.mockReset();
  siteSearchApi.deleteSite.mockResolvedValue(undefined);
  clientApi.searchClients.mockReset();
  clientApi.clientLocations.mockReset();
  clientApi.clientLocations.mockResolvedValue([]);
  clientApi.searchClients.mockResolvedValue([]);
  // Shared across tests because vi.hoisted runs once — without this a "was a toast shown" assertion
  // passes on a call the previous test made.
  display.mockClear();
  // The page keeps its search for the tab; without this one test's search greets the next.
  sessionStorage.clear();
});

const search = () => fireEvent.click(screen.getByTestId('site-search-submit'));

describe('SiteSearchPage — criteria form', () => {
  it('offers every criterion the legacy form does', () => {
    // Field-for-field with site_search.jsp. A missing criterion is a search someone can no longer
    // run, and there is no error to notice — the form just quietly does less.
    renderPage();

    for (const field of [
      'siteId',
      'siteStatusCode',
      'forestFileId',
      'roadSectionId',
      'structureInspectionStatusCode',
      'forestServiceRoad',
      // One control where legacy had three boxes: "Designated Maintainer Client Number", "Client
      // Location Code" and "Designated Maintainer". The criteria behind it are unchanged — a pick
      // sets the number and the location code, typed text searches the name.
      'maintainer',
      'crossingName',
      'orgUnit',
      'kiloStart',
      'kiloEnd',
      'managementOrgUnit',
      // Not on legacy's form: added on request, as on the reports.
      'businessAreaOrgUnit',
      'specialAccessCode',
      'siteTypeCode',
      'incomplete',
      'capitalRoad',
    ]) {
      expect(screen.getByTestId(`site-search-${field}`)).toBeInTheDocument();
    }
  });

  it('labels the fields in sentence case, the yes/no filters as a checkbox and a radio group', () => {
    renderPage();

    expect(screen.getByLabelText('Site #')).toBeInTheDocument();
    expect(screen.getByLabelText('Project file ID#')).toBeInTheDocument();
    expect(screen.getByLabelText('Crossing name')).toBeInTheDocument();
    // By role, because Carbon's ComboBox labels both the input and its toggle button — and because
    // asserting the role is what pins this as a lookup rather than the text box it replaced.
    expect(screen.getByRole('combobox', { name: 'Designated maintainer' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Incomplete data' })).toBeInTheDocument();
    const capitalRoad = screen.getByRole('group', { name: 'Capital road' });
    expect(within(capitalRoad).getByRole('radio', { name: 'Any' })).toBeChecked();
    expect(
      within(capitalRoad)
        .getAllByRole('radio')
        .map((radio) => radio.closest('.cds--radio-button-wrapper')?.textContent),
    ).toEqual(['Any', 'Yes', 'No']);
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('has no breadcrumb, and says what the page is for', async () => {
    renderPage();

    expect(await screen.findByText('Find a site and open its record')).toBeInTheDocument();
    expect(document.querySelector('.cds--breadcrumb')).toBeNull();
  });

  it('validates each kilometre bound on its own, beside the box', async () => {
    // Legacy raises one page-level "Kilometres must be numeric" for the pair, leaving the user to
    // work out which of the two boxes it means.
    renderPage();

    fireEvent.change(screen.getByTestId('site-search-kiloStart'), { target: { value: 'abc' } });

    expect(await screen.findByText('Kilometres must be a number, e.g. 12.5')).toBeInTheDocument();
    expect(screen.getByTestId('site-search-kiloStart')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('site-search-kiloEnd')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('labels each kilometre bound in full', () => {
    renderPage();

    expect(
      screen.getByLabelText('Kilometres from', { selector: '#site-search-kiloStart' }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText('Kilometres to', { selector: '#site-search-kiloEnd' }),
    ).toBeInTheDocument();
  });

  it('refuses a kilometre range that ends before it starts, on the "to" box', async () => {
    renderPage();
    fireEvent.change(screen.getByTestId('site-search-kiloStart'), { target: { value: '12.5' } });
    fireEvent.change(screen.getByTestId('site-search-kiloEnd'), { target: { value: '3' } });

    search();

    expect(await screen.findByText('Must be on or after Kilometres from')).toBeInTheDocument();
    expect(screen.getByTestId('site-search-kiloEnd')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('site-search-kiloStart')).not.toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(screen.getByTestId('site-search-kiloEnd')).toHaveFocus());
    expect(siteSearchApi.searchSites).not.toHaveBeenCalled();
  });

  it('accepts a decimal bound', () => {
    renderPage();

    fireEvent.change(screen.getByTestId('site-search-kiloStart'), { target: { value: '12.5' } });

    expect(screen.getByTestId('site-search-kiloStart')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('does not run a search while a bound is invalid', () => {
    renderPage();
    fireEvent.change(screen.getByTestId('site-search-kiloStart'), { target: { value: 'abc' } });

    search();

    expect(screen.queryByTestId('site-search-results')).not.toBeInTheDocument();
  });

  it('enforces the legacy maxlengths', () => {
    // These mirror the underlying column widths, so a longer value could never have matched.
    renderPage();

    expect(screen.getByTestId('site-search-siteId')).toHaveAttribute('maxlength', '14');
    expect(screen.getByTestId('site-search-forestFileId')).toHaveAttribute('maxlength', '10');
    expect(screen.getByTestId('site-search-crossingName')).toHaveAttribute('maxlength', '20');
  });

  it('records what the user types', () => {
    renderPage();
    const siteId = screen.getByTestId('site-search-siteId');

    fireEvent.change(siteId, { target: { value: '12345' } });

    expect(siteId).toHaveValue('12345');
  });

  it('ticks Incomplete data, and picks a Capital road answer', () => {
    renderPage();
    const incomplete = screen.getByRole('checkbox', { name: 'Incomplete data' });
    expect(incomplete).not.toBeChecked();

    fireEvent.click(incomplete);
    fireEvent.click(screen.getByRole('radio', { name: 'No' }));

    expect(incomplete).toBeChecked();
    expect(screen.getByRole('radio', { name: 'No' })).toBeChecked();
  });

  it('clears every criterion at once', () => {
    renderPage();
    const siteId = screen.getByTestId('site-search-siteId');
    fireEvent.change(siteId, { target: { value: '12345' } });

    fireEvent.click(screen.getByTestId('site-search-reset'));

    expect(siteId).toHaveValue('');
  });
});

/**
 * The headers as a sighted user reads them. A sortable header also carries text only a screen
 * reader hears, so its visible label is read rather than the whole cell.
 */
const headerLabels = () =>
  screen
    .getAllByRole('columnheader')
    .map((cell) => cell.querySelector('.cds--table-header-label')?.textContent ?? cell.textContent);

describe('SiteSearchPage — results', () => {
  it('shows no results table until a search is run', () => {
    // Legacy gates the whole block on `<c:if test="${search}">`. An empty table on an untouched
    // page reads as "no sites match", which is a different statement.
    renderPage();

    expect(screen.queryByTestId('site-search-results')).not.toBeInTheDocument();
  });

  it('shows the empty state, not an empty table, when nothing matched', async () => {
    renderPage();

    await searchAndWait();

    const empty = screen.getByTestId('site-search-empty');
    expect(empty).toMatchTextContent(
      /No results found\s*No records match your search criteria\. Try adjusting your filters and searching again\./,
    );
    // No table, header or pagination.
    expect(screen.queryByTestId('site-search-results')).toBeNull();
    expect(screen.queryByTestId('site-search-pagination')).toBeNull();
  });

  it('says the search is unavailable, in place of the results, when it fails', async () => {
    siteSearchApi.searchSites.mockRejectedValue(new Error('down'));
    renderPage();

    search();

    const error = await screen.findByTestId('site-search-error', {}, { timeout: 3000 });
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toMatchTextContent(
      /Site search unavailable\s*Unable to retrieve site search results\. Try again\./,
    );
  });

  it('shows a skeleton while the search runs, not "No sites found."', async () => {
    // An empty table mid-search says the search finished and matched nothing — a different answer,
    // and one a user would act on by changing their criteria.
    let resolve: (page: unknown) => void = () => {};
    siteSearchApi.searchSites.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    renderPage();

    search();

    expect(await screen.findByTestId('site-search-loading')).toBeInTheDocument();
    expect(screen.queryByText('No sites found.')).not.toBeInTheDocument();
    resolve(emptyPage());
  });

  it('sends the criteria the user submitted', async () => {
    renderPage();
    fireEvent.change(screen.getByTestId('site-search-siteId'), { target: { value: '12345' } });
    fireEvent.click(screen.getByRole('radio', { name: 'No' }));

    await searchAndWait();

    expect(siteSearchApi.searchSites).toHaveBeenCalledWith(
      expect.objectContaining({ siteId: '12345', capitalRoad: 'false' }),
      0,
      20,
      DEFAULT_ORDER,
    );
  });

  it('does not search while the user is still typing', async () => {
    // The query is keyed on the submitted criteria, not the form. Keyed on the form it would fire a
    // request per keystroke, and editing after a search would change what the visible rows claim.
    renderPage();

    fireEvent.change(screen.getByTestId('site-search-siteId'), { target: { value: '12345' } });

    expect(siteSearchApi.searchSites).not.toHaveBeenCalled();
  });

  it('renders the rows the server returned', async () => {
    siteSearchApi.searchSites.mockResolvedValue({
      ...emptyPage(),
      content: [site('SITE-1')],
      totalElements: 1,
      totalPages: 1,
    });
    renderPage();

    await searchAndWait();

    expect(screen.getByTestId('site-row-SITE-1')).toBeInTheDocument();
    expect(screen.getByText('Deadman Creek')).toBeInTheDocument();
    // The district's code alone.
    expect(within(screen.getByTestId('site-row-SITE-1')).getByText('DPG')).toBeInTheDocument();
    // Project File ID#-Br. is the two columns joined, which is how legacy renders it.
    expect(screen.getByText('R00123-01')).toBeInTheDocument();
  });

  it('asks the server for the next page, one-based on screen and zero-based on the wire', async () => {
    siteSearchApi.searchSites.mockResolvedValue({
      ...emptyPage(),
      content: [site('SITE-1')],
      totalElements: 40,
      totalPages: 2,
    });
    renderPage();
    await searchAndWait();

    fireEvent.click(screen.getByLabelText('Next page'));

    await waitFor(() => {
      expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(
        expect.anything(),
        1,
        20,
        DEFAULT_ORDER,
      );
    });
  });

  it('goes back to page one when a new search is run', async () => {
    // Page 4 of the previous result set is an empty table under a search that now matches twelve.
    siteSearchApi.searchSites.mockResolvedValue({
      ...emptyPage(),
      content: [site('SITE-1')],
      totalElements: 40,
      totalPages: 2,
    });
    renderPage();
    await searchAndWait();
    fireEvent.click(screen.getByLabelText('Next page'));
    await waitFor(() => {
      expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(
        expect.anything(),
        1,
        20,
        DEFAULT_ORDER,
      );
    });

    search();

    await waitFor(() => {
      expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(
        expect.anything(),
        0,
        20,
        DEFAULT_ORDER,
      );
    });
  });

  it('says so when the search fails, rather than showing an empty table', async () => {
    siteSearchApi.searchSites.mockRejectedValue(new Error('500'));
    renderPage();

    search();

    expect(await screen.findByTestId('site-search-error')).toBeInTheDocument();
    expect(screen.queryByText('No sites found.')).not.toBeInTheDocument();
  });

  it('reports the total number of matches, not the size of the page', async () => {
    // The count comes from the server's totalElements. Taken from the rows on screen it would say
    // "20 matches" for a result set of two thousand, which is worse than no count at all.
    siteSearchApi.searchSites.mockResolvedValue({
      ...emptyPage(),
      content: [site('SITE-1')],
      totalElements: 1997,
      totalPages: 100,
    });
    renderPage();

    await searchAndWait();

    expect(screen.getByText('Sites — 1997 matches')).toBeInTheDocument();
  });

  it('says "1 match", not "1 matches"', async () => {
    siteSearchApi.searchSites.mockResolvedValue({
      ...emptyPage(),
      content: [site('SITE-1')],
      totalElements: 1,
      totalPages: 1,
    });
    renderPage();

    await searchAndWait();

    expect(screen.getByText('Sites — 1 match')).toBeInTheDocument();
  });

  it('falls back to the code alone when a site has no district name', async () => {
    // A site with no org unit at all is normal — it is what "Incomplete Data?" finds — so the cell
    // has to degrade rather than render "DPG — undefined" or a leading dash.
    siteSearchApi.searchSites.mockResolvedValue({
      ...emptyPage(),
      content: [{ ...site('NO-NAME'), orgUnitName: null }],
      totalElements: 1,
      totalPages: 1,
    });
    renderPage();

    await searchAndWait();

    expect(screen.getByText('DPG')).toBeInTheDocument();
  });

  it('renders the status as a coloured pill', async () => {
    siteSearchApi.searchSites.mockResolvedValue({
      ...emptyPage(),
      content: [
        site('SITE-1'),
        {
          ...site('SITE-2'),
          crossingSiteStatusCode: 'BAR',
          crossingSiteStatusDescription: 'Barricaded',
        },
      ],
      totalElements: 2,
      totalPages: 1,
    });
    renderPage();

    await searchAndWait();

    // The colour comes from the code, so a reworded description cannot silently change it.
    expect(screen.getByText('Active').closest('.cds--tag')).toHaveClass('cds--tag--green');
    expect(screen.getByText('Barricaded').closest('.cds--tag')).toHaveClass('cds--tag--red');
  });

  it('shows no pill at all for a site with no status', async () => {
    // "Incomplete Data?" exists to find these. An empty outlined pill would read as a status whose
    // name failed to load.
    siteSearchApi.searchSites.mockResolvedValue({
      ...emptyPage(),
      content: [
        { ...site('NO-STATUS'), crossingSiteStatusCode: null, crossingSiteStatusDescription: null },
      ],
      totalElements: 1,
      totalPages: 1,
    });
    renderPage();

    await searchAndWait();

    expect(screen.getByTestId('site-row-NO-STATUS').querySelector('.cds--tag')).toBeNull();
  });

  it('renders the legacy columns in the legacy order', async () => {
    siteSearchApi.searchSites.mockResolvedValue(onePage());
    renderPage();
    await searchAndWait();

    const headers = headerLabels();
    expect(headers).toEqual([
      'Site #',
      'District code',
      'Forest Service Road',
      'KM',
      'Crossing Name',
      'Project File ID#-Br.',
      'Status',
    ]);
  });
});

describe('SiteSearchPage — the Delete column is privilege-gated', () => {
  beforeEach(() => siteSearchApi.searchSites.mockResolvedValue(onePage()));

  it('is absent for a user without the destructive capability', async () => {
    // Legacy wraps this column in <cbr:authorize grantedAction="/deleteSite">. An action you cannot
    // perform is never rendered — not disabled (cbr-navigation.local.md §2).
    renderPage(false);
    await searchAndWait();

    const headers = headerLabels();
    expect(headers).not.toContain('Actions');
  });

  it('is present for CBR_LEVEL_2 and above', async () => {
    renderPage(true);
    await searchAndWait();

    const headers = headerLabels();
    expect(headers).toContain('Actions');
  });
});

describe('SiteSearchPage — the dropdowns come from the server', () => {
  it('shows "All" in every list with nothing chosen, as the value applied', async () => {
    // Nothing chosen is no filter: every site. "All" is first in a single select's list, so a
    // choice can be undone, and is announced as the field's value.
    renderPage();

    await waitFor(() => {
      expect(multiSelectText('site-search-siteStatusCode')).toContain('All');
    });
    const siteType = screen.getByTestId('site-search-siteTypeCode');
    expect(within(siteType).getAllByRole('option')[0]).toHaveTextContent('All');
    expect(siteType).toHaveValue('');
    // Carbon adds its own "Total items selected" after the label.
    // Said on reaching the field, as its value.
    expect(screen.getByRole('combobox', { name: /^Forest district/ })).toHaveAccessibleDescription(
      'All',
    );
  });

  it('offers BCTS Business Area from its lookup, All until chosen, and searches on it', async () => {
    api.getBusinessAreas.mockResolvedValue([
      { orgUnitNo: '1773', orgUnitCode: 'TCH', orgUnitName: 'Chinook' },
    ]);
    renderPage();
    expect(multiSelectText('site-search-businessAreaOrgUnit')).toContain('All');
    await waitFor(async () => {
      expect(await multiSelectOptions('site-search-businessAreaOrgUnit')).toEqual([
        'TCH - Chinook',
      ]);
    });

    await toggleMultiSelect('site-search-businessAreaOrgUnit', 'TCH - Chinook');
    await searchAndWait();

    expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(
      expect.objectContaining({ businessAreaOrgUnit: ['1773'] }),
      0,
      20,
      DEFAULT_ORDER,
    );
  });

  it('searches on every status ticked, and on none once they are unticked', async () => {
    api.getSiteStatusCodes.mockResolvedValue([
      { code: 'ACT', description: 'Active' },
      { code: 'BAR', description: 'Barricaded' },
    ]);
    renderPage();
    await waitFor(async () => {
      expect(await multiSelectOptions('site-search-siteStatusCode')).toHaveLength(2);
    });

    await toggleMultiSelect('site-search-siteStatusCode', 'ACT - Active', 'BAR - Barricaded');
    await searchAndWait();
    expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(
      expect.objectContaining({ siteStatusCode: ['ACT', 'BAR'] }),
      0,
      20,
      DEFAULT_ORDER,
    );

    await toggleMultiSelect('site-search-siteStatusCode', 'ACT - Active', 'BAR - Barricaded');
    await searchAndWait();
    expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(
      expect.objectContaining({ siteStatusCode: [] }),
      0,
      20,
      DEFAULT_ORDER,
    );
  });

  it('narrows Forest district to the Areas picked, drops a district outside them, and searches by Area', async () => {
    api.getAreas.mockResolvedValue([
      { orgUnitNo: '1', orgUnitCode: 'RCO', orgUnitName: 'Coast Forest Region', districts: ['18'] },
      {
        orgUnitNo: '2',
        orgUnitCode: 'RNI',
        orgUnitName: 'Northern Interior Forest Region',
        districts: ['21'],
      },
    ]);
    api.getForestDistricts.mockResolvedValue([
      { orgUnitNo: '18', orgUnitCode: 'DCK', orgUnitName: 'Chilliwack' },
      { orgUnitNo: '21', orgUnitCode: 'DPG', orgUnitName: 'Prince George' },
    ]);
    renderPage();
    await waitFor(
      async () =>
        expect(await multiSelectOptions('site-search-areaOrgUnit')).toEqual([
          'RCO - Coast',
          'RNI - Northern Interior',
        ]),
      { timeout: 5000 },
    );
    await toggleMultiSelect('site-search-orgUnit', 'DCK - Chilliwack', 'DPG - Prince George');

    await toggleMultiSelect('site-search-areaOrgUnit', 'RNI - Northern Interior');

    // Only Northern Interior's district is offered, and Chilliwack, outside it, is dropped.
    expect(await multiSelectOptions('site-search-orgUnit')).toEqual(['DPG - Prince George']);
    await searchAndWait();
    expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(
      expect.objectContaining({ areaOrgUnit: ['2'], orgUnit: ['21'] }),
      0,
      20,
      DEFAULT_ORDER,
    );
  });

  it('keeps Management area unavailable, and says why, until a district is chosen', async () => {
    // The list is the chosen districts' areas, so it is empty until one is chosen. Unavailable
    // rather than disabled: it stays focusable, and a screen reader hears the reason.
    api.getForestDistricts.mockResolvedValue([
      { orgUnitNo: '18', orgUnitCode: 'DPG', orgUnitName: 'Prince George' },
    ]);
    api.getManagementAreas.mockResolvedValue([
      { orgUnitNo: '26', orgUnitCode: 'DRV', orgUnitName: 'Robson Valley' },
    ]);
    renderPage();
    const management = screen.getByRole('combobox', { name: /^Management area/ });
    expect(management).toHaveAttribute('aria-disabled', 'true');
    // The reason, then the value.
    expect(management).toHaveAccessibleDescription('Select a forest district first All');
    // Focusable once the lists have loaded: aria-disabled, not the disabled attribute.
    await waitFor(() => expect(management).not.toHaveAttribute('disabled'));
    // But it does not open, or take typing, while unavailable. A dispatched click: Playwright's
    // own will not click what is aria-disabled.
    fireEvent.click(management);
    expect(management).toHaveAttribute('aria-expanded', 'false');
    expect(management).toHaveAttribute('readonly');
    await waitFor(async () => {
      expect(await multiSelectOptions('site-search-orgUnit')).toEqual(['DPG - Prince George']);
    });

    await toggleMultiSelect('site-search-orgUnit', 'DPG - Prince George');

    await waitFor(() => expect(management).not.toHaveAttribute('aria-disabled'));
    expect(screen.queryByText('Select a forest district first')).toBeNull();
  });

  it('shows what is picked in place of "Any …", which would contradict the picks', async () => {
    api.getForestDistricts.mockResolvedValue([
      { orgUnitNo: '18', orgUnitCode: 'DPG', orgUnitName: 'Prince George' },
      { orgUnitNo: '21', orgUnitCode: 'DKA', orgUnitName: 'Thompson Rivers' },
    ]);
    renderPage();
    await waitFor(async () => {
      expect(await multiSelectOptions('site-search-orgUnit')).toHaveLength(2);
    });

    await toggleMultiSelect('site-search-orgUnit', 'DPG - Prince George', 'DKA - Thompson Rivers');

    expect(multiSelectText('site-search-orgUnit')).toContain(
      'DPG - Prince George, DKA - Thompson Rivers',
    );
    expect(multiSelectText('site-search-orgUnit')).not.toContain('Any district');
  });

  it('labels an option "CODE - Description"', async () => {
    // The code is what the business says out loud and what appears on paper; the description alone
    // leaves the user translating between the two.
    api.getSiteStatusCodes.mockResolvedValue([{ code: 'ACT', description: 'Active' }]);
    api.getForestDistricts.mockResolvedValue([
      { orgUnitNo: '18', orgUnitCode: 'DPG', orgUnitName: 'Prince George' },
    ]);
    renderPage();

    await waitFor(async () => {
      expect(await multiSelectOptions('site-search-siteStatusCode')).toEqual(['ACT - Active']);
    });
    expect(await multiSelectOptions('site-search-orgUnit')).toEqual(['DPG - Prince George']);
  });

  it('still submits the org unit number, not its code', async () => {
    // Only the label gained the code. The value stays the number CROSSING_SITE.ORG_UNIT_NO holds —
    // a code is not unique across the org hierarchy, so submitting one would be ambiguous.
    api.getForestDistricts.mockResolvedValue([
      { orgUnitNo: '18', orgUnitCode: 'DPG', orgUnitName: 'Prince George' },
    ]);
    renderPage();
    await waitFor(async () => {
      expect(await multiSelectOptions('site-search-orgUnit')).toEqual(['DPG - Prince George']);
    });

    await toggleMultiSelect('site-search-orgUnit', 'DPG - Prince George');
    await searchAndWait();

    expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(
      expect.objectContaining({ orgUnit: ['18'] }),
      0,
      20,
      DEFAULT_ORDER,
    );
  });

  it('falls back to whichever half exists when reference data is incomplete', async () => {
    api.getSiteTypeCodes.mockResolvedValue([{ code: 'CRS', description: null }]);
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('site-search-siteTypeCode')).toMatchTextContent('CRS');
    });
    expect(screen.getByTestId('site-search-siteTypeCode')).not.toMatchTextContent('CRS -');
  });

  it('fills every parameterless list from its own lookup', async () => {
    // Six lists, six near-identical wirings: crossing two of them produces a form that renders
    // fine and filters on the wrong column. Distinct values per list are what catch that.
    api.getStructureInspectionStatusCodes.mockResolvedValue([
      { code: 'INS', description: 'From the inspection lookup' },
    ]);
    api.getSpecialAccessCodes.mockResolvedValue([
      { code: 'ACC', description: 'From the access lookup' },
    ]);
    api.getSiteTypeCodes.mockResolvedValue([{ code: 'TYP', description: 'From the type lookup' }]);
    api.getForestDistricts.mockResolvedValue([
      { orgUnitNo: '18', orgUnitCode: 'DPG', orgUnitName: 'From the district lookup' },
    ]);
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('site-search-structureInspectionStatusCode')).toMatchTextContent(
        'From the inspection lookup',
      );
    });
    expect(await multiSelectOptions('site-search-specialAccessCode')).toEqual([
      'ACC - From the access lookup',
    ]);
    expect(screen.getByTestId('site-search-siteTypeCode')).toMatchTextContent(
      'From the type lookup',
    );
    expect(await multiSelectOptions('site-search-orgUnit')).toEqual([
      'DPG - From the district lookup',
    ]);
  });

  it('leaves Management Area empty until a district is chosen', async () => {
    api.getForestDistricts.mockResolvedValue([
      { orgUnitNo: '18', orgUnitCode: 'DPG', orgUnitName: 'Prince George' },
    ]);
    renderPage();

    await waitFor(async () => {
      expect(await multiSelectOptions('site-search-orgUnit')).toEqual(['DPG - Prince George']);
    });
    expect(api.getManagementAreas).not.toHaveBeenCalled();
  });

  it('loads the management areas of every district picked, together', async () => {
    api.getForestDistricts.mockResolvedValue([
      { orgUnitNo: '18', orgUnitCode: 'DPG', orgUnitName: 'Prince George' },
      { orgUnitNo: '21', orgUnitCode: 'DKA', orgUnitName: 'Thompson Rivers' },
    ]);
    api.getManagementAreas.mockResolvedValue([
      { orgUnitNo: '26', orgUnitCode: 'DRV', orgUnitName: 'Robson Valley' },
    ]);
    renderPage();
    await waitFor(async () => {
      expect(await multiSelectOptions('site-search-orgUnit')).toHaveLength(2);
    });

    await toggleMultiSelect('site-search-orgUnit', 'DPG - Prince George');
    await waitFor(() => expect(api.getManagementAreas).toHaveBeenCalledWith('18'));
    await waitFor(async () => {
      expect(await multiSelectOptions('site-search-managementOrgUnit')).toEqual([
        'DRV - Robson Valley',
      ]);
    });

    // Sorted, so the order districts are picked in does not split the cache.
    await toggleMultiSelect('site-search-orgUnit', 'DKA - Thompson Rivers');
    await waitFor(() => expect(api.getManagementAreas).toHaveBeenCalledWith('18,21'));
  });

  it('keeps the areas picked when a district is added, and clears them when one is removed', async () => {
    // Removing a district may remove the district an area belongs to. Keeping the area would
    // submit a filter the user can no longer see in the list.
    api.getForestDistricts.mockResolvedValue([
      { orgUnitNo: '18', orgUnitCode: 'DPG', orgUnitName: 'Prince George' },
      { orgUnitNo: '21', orgUnitCode: 'DKA', orgUnitName: 'Thompson Rivers' },
    ]);
    api.getManagementAreas.mockResolvedValue([
      { orgUnitNo: '26', orgUnitCode: 'DRV', orgUnitName: 'Robson Valley' },
    ]);
    renderPage();
    await waitFor(async () => {
      expect(await multiSelectOptions('site-search-orgUnit')).toHaveLength(2);
    });
    await toggleMultiSelect('site-search-orgUnit', 'DPG - Prince George');
    await waitFor(async () => {
      expect(await multiSelectOptions('site-search-managementOrgUnit')).toEqual([
        'DRV - Robson Valley',
      ]);
    });
    await toggleMultiSelect('site-search-managementOrgUnit', 'DRV - Robson Valley');

    await toggleMultiSelect('site-search-orgUnit', 'DKA - Thompson Rivers');
    await waitFor(async () => {
      expect(await multiSelectSelected('site-search-managementOrgUnit')).toEqual([
        'DRV - Robson Valley',
      ]);
    });

    await toggleMultiSelect('site-search-orgUnit', 'DPG - Prince George');
    await searchAndWait();
    expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(
      expect.objectContaining({ orgUnit: ['21'], managementOrgUnit: [] }),
      0,
      20,
      DEFAULT_ORDER,
    );
  });
});

describe('SiteSearchPage — the Status list comes from the server', () => {
  it('fills the Status list with what the endpoint returned', async () => {
    api.getSiteStatusCodes.mockResolvedValue(statuses);
    renderPage();

    await waitFor(async () => {
      const options = await multiSelectOptions('site-search-siteStatusCode');
      expect(options.join(' ')).toContain('Active');
      expect(options.join(' ')).toContain('Decommissioned');
    });
  });

  it('lists the options in name order — the part after the code — as every multi-select does', async () => {
    api.getSiteStatusCodes.mockResolvedValue([
      { code: 'A', description: 'Zed' },
      { code: 'Z', description: 'Ay' },
    ]);
    renderPage();

    await waitFor(async () => {
      expect(await multiSelectOptions('site-search-siteStatusCode')).toEqual(['Z - Ay', 'A - Zed']);
    });
  });

  it('starts with nothing ticked, which means "do not filter on status"', async () => {
    api.getSiteStatusCodes.mockResolvedValue(statuses);
    renderPage();

    await waitFor(async () => {
      expect(await multiSelectOptions('site-search-siteStatusCode')).not.toHaveLength(0);
    });
    expect(await multiSelectSelected('site-search-siteStatusCode')).toEqual([]);
  });

  it('still lets the user search when the lookup fails', async () => {
    // Every criterion is optional, so a missing Status list is a lost filter, not a lost page.
    // Blocking the form on it would turn a reference-data outage into an outage of the screen.
    api.getSiteStatusCodes.mockRejectedValue(new Error('500'));
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('site-search-codes-error')).toBeInTheDocument();
    });
    expect(screen.getByText('Some filters could not be loaded')).toBeInTheDocument();
    await searchAndWait();
  });
});

describe('SiteSearchPage — backend status', () => {
  it('shows no standing notice when everything is working', () => {
    // There was a "Search is not connected yet" notice here while the search was a stub. It is
    // gone, and this test is what stops it — or anything like it — coming back unnoticed: a banner
    // that outlives the condition it described tells users their results are fake.
    renderPage();

    expect(screen.queryByTestId('site-search-codes-error')).not.toBeInTheDocument();
    expect(screen.queryByText(/not connected/i)).not.toBeInTheDocument();
  });

  it('links a site number to its detail page', async () => {
    siteSearchApi.searchSites.mockResolvedValue({
      ...emptyPage(),
      content: [site('SITE-1')],
      totalElements: 1,
      totalPages: 1,
    });
    renderPage();

    await searchAndWait();

    expect(screen.getByRole('link', { name: 'SITE-1' })).toHaveAttribute(
      'href',
      '/inventory/site/SITE-1',
    );
  });
});

describe('SiteSearchPage — deleting a site', () => {
  const oneResult = () => ({
    ...emptyPage(),
    content: [site('SITE-1')],
    totalElements: 1,
    totalPages: 1,
  });

  /** Searches, then opens the confirmation for the single result. */
  const openDeleteConfirmation = async () => {
    siteSearchApi.searchSites.mockResolvedValue(oneResult());
    renderPage(true);
    await searchAndWait();

    fireEvent.click(screen.getByTestId('site-delete-SITE-1'));
    await screen.findByText('Delete site');
  };

  it('asks before deleting, and says it cannot be undone', async () => {
    // A hard delete with no history row behind it. The warning is the only thing standing between
    // a mis-click and unrecoverable data.
    await openDeleteConfirmation();

    expect(screen.getByText(/cannot be undone/i)).toBeInTheDocument();
    expect(siteSearchApi.deleteSite).not.toHaveBeenCalled();
  });

  it('deletes nothing when the confirmation is dismissed', async () => {
    await openDeleteConfirmation();

    fireEvent.click(screen.getByText('Cancel'));

    expect(siteSearchApi.deleteSite).not.toHaveBeenCalled();
  });

  it('says Delete beside the icon, as every Actions column does, naming what it deletes', async () => {
    siteSearchApi.searchSites.mockResolvedValue(oneResult());
    renderPage(true);
    await searchAndWait();

    const button = screen.getByTestId('site-delete-SITE-1');
    expect(screen.getByRole('button', { name: 'Delete site SITE-1' })).toBe(button);
    expect(button.querySelector('svg')).not.toBeNull();
  });

  it('deletes the site that was chosen', async () => {
    await openDeleteConfirmation();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(siteSearchApi.deleteSite).toHaveBeenCalledWith('SITE-1');
    });
  });

  it('re-runs the search afterwards rather than dropping the row locally', async () => {
    // The deleted site changes the total and therefore the paging. A page that removes a row
    // without re-counting shows "20 matches" above nineteen rows.
    await openDeleteConfirmation();
    const searchesBefore = siteSearchApi.searchSites.mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(siteSearchApi.searchSites.mock.calls.length).toBeGreaterThan(searchesBefore);
    });
  });

  it('shows the server’s reason when the delete is refused', async () => {
    // The 409 detail is the only place the user learns that an archived structure is in the way —
    // the results table shows no structures at all.
    siteSearchApi.deleteSite.mockRejectedValue({
      body: { detail: 'Site SITE-1 has 2 associated archived structure(s) and cannot be deleted.' },
    });
    await openDeleteConfirmation();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    const notice = await screen.findByTestId('site-search-notice');
    expect(notice).toHaveAttribute('role', 'alert');
    expect(notice).toMatchTextContent(
      /Site SITE-1 was not deleted\s*Site SITE-1 has 2 associated archived structure\(s\) and cannot be deleted\./,
    );
  });

  it('reports a failed delete above the results, no toast, until the next search', async () => {
    siteSearchApi.deleteSite.mockRejectedValue(new Error('network'));
    await openDeleteConfirmation();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByTestId('site-search-notice')).toBeInTheDocument();
    expect(display).not.toHaveBeenCalled();
    // Gone on the next search, so it never sits above a different list.
    await searchAndWait();
    expect(screen.queryByTestId('site-search-notice')).toBeNull();
  });

  it('falls back to its own wording when the failure carries no explanation', async () => {
    // An ApiError's own message is the bare status phrase — "Conflict" — which tells the user
    // nothing. A sentence naming the site is worth more.
    siteSearchApi.deleteSite.mockRejectedValue({ body: null });
    await openDeleteConfirmation();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByTestId('site-search-notice')).toMatchTextContent(
      /could not be deleted/i,
    );
  });

  it('confirms a delete that worked, since the row simply vanishes otherwise', async () => {
    siteSearchApi.deleteSite.mockResolvedValue(undefined);
    await openDeleteConfirmation();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    const notice = await screen.findByTestId('site-search-notice');
    expect(notice).toMatchTextContent('Site SITE-1 deleted');
    expect(notice).toHaveAttribute('role', 'status');
    // Closed by the user: it has no timeout.
    fireEvent.click(within(notice).getByRole('button', { name: /close/i }));
    expect(screen.queryByTestId('site-search-notice')).toBeNull();
  });

  it('offers no delete at all to a user without the capability', async () => {
    // Legacy wraps the column in <cbr:authorize grantedAction="/deleteSite">. The backend refuses
    // as well; this is the half that stops the action being offered in the first place.
    siteSearchApi.searchSites.mockResolvedValue(oneResult());
    renderPage(false);
    await searchAndWait();

    expect(screen.queryByTestId('site-delete-SITE-1')).not.toBeInTheDocument();
  });
});

describe('SiteSearchPage — Designated Maintainer', () => {
  const canfor = {
    clientNumber: '00001012',
    clientLocnCode: '00',
    clientName: 'CANFOR CORPORATION',
    clientLocnName: null,
    city: 'Vancouver',
  };

  const maintainerField = () => screen.getByRole('combobox', { name: 'Designated maintainer' });

  /** The criteria the page sent on the most recent search. */
  const sentCriteria = () => siteSearchApi.searchSites.mock.calls.at(-1)?.[0];

  it('does not look anything up until the term could narrow something', async () => {
    // Two letters match a large share of the client table, so the request is pure cost. The
    // backend applies the same floor; this stops the round trip happening at all.
    renderPage();

    await userEvent.fill(maintainerField(), 'ca');

    await waitFor(() => {
      expect(clientApi.searchClients).not.toHaveBeenCalled();
    });
  });

  it('looks up a term once the user stops typing, not once per keystroke', async () => {
    renderPage();

    await userEvent.fill(maintainerField(), 'canfor');

    await waitFor(() => {
      // Scoped: this field offers the clients already maintaining a site, which is a different
      // set from the road-file holders the road lookup offers.
      expect(clientApi.searchClients).toHaveBeenCalledWith('canfor', 'MAINTAINERS');
    });
    expect(clientApi.searchClients).toHaveBeenCalledTimes(1);
  });

  it('searches on the client number once a suggestion is picked', async () => {
    // A pick names the client, not one of its offices — Location is a filter of its own beside it
    // since 2026-09-23. The lookup now offers each client once rather than once per location.
    clientApi.searchClients.mockResolvedValue([canfor]);
    renderPage();

    await userEvent.fill(maintainerField(), 'canfor');
    await userEvent.click(await screen.findByText(/CANFOR CORPORATION/));
    await searchAndWait();

    expect(sentCriteria()).toMatchObject({
      clientNumber: '00001012',
      // Not taken from the pick: the location filter is the user's own second choice.
      clientLocationCode: '',
      // A pick is the precise form of the filter, so the name it replaces must not still apply.
      primaryUserName: '',
    });
  });

  it("offers the chosen client's locations, and searches on the one picked", async () => {
    clientApi.searchClients.mockResolvedValue([canfor]);
    clientApi.clientLocations.mockResolvedValue([
      {
        clientNumber: '00001012',
        clientLocnCode: '00',
        clientName: 'CANFOR CORPORATION',
        clientLocnName: 'HEAD OFFICE',
        city: 'VANCOUVER',
      },
      {
        clientNumber: '00001012',
        clientLocnCode: '01',
        clientName: 'CANFOR CORPORATION',
        clientLocnName: 'PRINCE GEORGE',
        city: 'PRINCE GEORGE',
      },
    ]);
    renderPage();

    await userEvent.fill(maintainerField(), 'canfor');
    await userEvent.click(await screen.findByText(/CANFOR CORPORATION/));

    const location = screen.getByTestId('site-search-clientLocationCode');
    await waitFor(() => expect(location).not.toBeDisabled());
    fireEvent.change(location, { target: { value: '01' } });
    await searchAndWait();

    expect(sentCriteria()).toMatchObject({ clientNumber: '00001012', clientLocationCode: '01' });
  });

  it('keeps the location filter unavailable, and says why, until a maintainer is chosen', async () => {
    // A location code on its own filters every client's office 01 at once, which is not a question
    // anyone means to ask. The same rule Management area follows under Forest district.
    renderPage();

    const location = screen.getByTestId('site-search-clientLocationCode');
    // Focusable: aria-disabled, not the disabled attribute.
    expect(location).not.toHaveAttribute('disabled');
    expect(location).toHaveAttribute('aria-disabled', 'true');
    expect(location).toHaveAccessibleDescription('Select a designated maintainer first');
    expect(location).toHaveValue('');
  });

  it('drops the location when the maintainer is cleared', async () => {
    clientApi.searchClients.mockResolvedValue([canfor]);
    clientApi.clientLocations.mockResolvedValue([
      {
        clientNumber: '00001012',
        clientLocnCode: '01',
        clientName: 'CANFOR CORPORATION',
        clientLocnName: 'PRINCE GEORGE',
        city: 'PRINCE GEORGE',
      },
    ]);
    renderPage();

    await userEvent.fill(maintainerField(), 'canfor');
    await userEvent.click(await screen.findByText(/CANFOR CORPORATION/));
    const location = screen.getByTestId('site-search-clientLocationCode');
    await waitFor(() => expect(location).not.toBeDisabled());
    fireEvent.change(location, { target: { value: '01' } });

    // Typing over the pick clears it, and the location goes with it.
    await userEvent.fill(maintainerField(), 'other');
    await searchAndWait();

    expect(sentCriteria()).toMatchObject({ clientNumber: '', clientLocationCode: '' });
  });

  it('still searches on the name when the term matches no suggestion', async () => {
    // What the field did before the lookup existed, and what a term like "canfor" needs — several
    // distinct clients carry that name and no single pick covers them. The search is not refused,
    // because the backend has accepted a name all along.
    clientApi.searchClients.mockResolvedValue([]);
    renderPage();

    await userEvent.fill(maintainerField(), 'canfor');
    await searchAndWait();

    expect(sentCriteria()).toMatchObject({
      primaryUserName: 'canfor',
      clientNumber: '',
      clientLocationCode: '',
    });
    // The one lookup where a name alone searches: no "Select a maintainer from the list".
    expect(screen.queryByText('Select a maintainer from the list')).toBeNull();
    // Nothing matched: the list says so, on a line that cannot be picked.
    expect(
      await screen.findByRole('option', {
        name: 'No maintainers found. Check the spelling and try again',
      }),
    ).toHaveAttribute('disabled');
  });

  it('clears the field on Reset, text and all', async () => {
    // Carbon holds `allowCustomValue` text in its own state, so clearing the criteria is not
    // enough on its own — the component is remounted. Without that the name stays on screen
    // looking like a filter that is no longer applied.
    renderPage();

    await userEvent.fill(maintainerField(), 'canfor');
    fireEvent.click(screen.getByTestId('site-search-reset'));

    await waitFor(() => {
      expect(maintainerField()).toHaveValue('');
    });
  });
});

describe('SiteSearchPage — User Kilometres', () => {
  it('is not offered as a criterion', () => {
    // Removed deliberately, 2026-09-23. Legacy has it as a live range on `site_search.jsp:147-149`
    // — this is a divergence by decision, not a gap. The column and the backend filter both remain.
    renderPage();

    expect(screen.queryByTestId('site-search-userKmStart')).not.toBeInTheDocument();
    expect(screen.queryByTestId('site-search-userKmEnd')).not.toBeInTheDocument();
    expect(screen.queryByText('User Kilometres')).not.toBeInTheDocument();
  });
});

describe('SiteSearchPage — sorting by a header', () => {
  beforeEach(() => siteSearchApi.searchSites.mockResolvedValue(onePage()));

  // Carbon puts a sortable header's own props on the button inside it, so the test id is the button.
  // Found rather than got: while a page loads the table is a skeleton, with no headers to click.
  const sortBy = async (column: string) => {
    fireEvent.click(await screen.findByTestId(`site-search-sort-${column}`));
    await screen.findByTestId('site-search-results');
  };

  const manyResults = () =>
    siteSearchApi.searchSites.mockResolvedValue({
      ...emptyPage(),
      content: [site('SITE-1')],
      totalElements: 40,
      totalPages: 2,
    });

  it("sorts by Forest Service Road on the server, LRMOPS's name looked up for every match", async () => {
    renderPage();
    await searchAndWait();

    await sortBy('FOREST_SERVICE_ROAD');

    await waitFor(() => {
      expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(expect.anything(), 0, 20, [
        { column: 'FOREST_SERVICE_ROAD', direction: 'ASC' },
      ]);
    });
  });

  it('asks the server to sort every match, not the rows on screen', async () => {
    // The results are paged on the server, so ordering the twenty rows in hand would not be a sort
    // of the search at all.
    renderPage();
    await searchAndWait();

    await sortBy('CROSSING_NAME');

    await waitFor(() => {
      expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(expect.anything(), 0, 20, [
        {
          column: 'CROSSING_NAME',
          direction: 'ASC',
        },
      ]);
    });
  });

  it('turns descending on a second click and back to legacy order on a third', async () => {
    renderPage();
    await searchAndWait();

    await sortBy('KILOMETRES');
    await sortBy('KILOMETRES');
    await waitFor(() => {
      expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(expect.anything(), 0, 20, [
        {
          column: 'KILOMETRES',
          direction: 'DESC',
        },
      ]);
    });

    await sortBy('KILOMETRES');
    await waitFor(() => {
      expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(
        expect.anything(),
        0,
        20,
        DEFAULT_ORDER,
      );
    });
  });

  it('goes back to page one when the order changes', async () => {
    // Page two in one order is a different twenty sites in another.
    manyResults();
    renderPage();
    await searchAndWait();
    fireEvent.click(screen.getByLabelText('Next page'));
    await waitFor(() => {
      expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(
        expect.anything(),
        1,
        20,
        DEFAULT_ORDER,
      );
    });

    // Site # is the default column: its first click turns it descending.
    await sortBy('SITE_ID');

    await waitFor(() => {
      expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(expect.anything(), 0, 20, [
        { column: 'SITE_ID', direction: 'DESC' },
      ]);
    });
  });

  it('does not offer to sort the Actions column', async () => {
    renderPage(true);
    await searchAndWait();

    const actions = screen
      .getAllByRole('columnheader')
      .find((cell) => cell.textContent === 'Actions') as HTMLElement;
    expect(within(actions).queryByRole('button')).not.toBeInTheDocument();
  });

  it('forgets the order on Reset', async () => {
    renderPage();
    await searchAndWait();
    await sortBy('STATUS');

    fireEvent.click(screen.getByTestId('site-search-reset'));
    await searchAndWait();

    await waitFor(() => {
      expect(siteSearchApi.searchSites).toHaveBeenLastCalledWith(
        expect.anything(),
        0,
        20,
        DEFAULT_ORDER,
      );
    });
  });
});

describe('SiteSearchPage — coming back to the search', () => {
  beforeEach(() => siteSearchApi.searchSites.mockResolvedValue(onePage()));

  it('finds the last search as it was left, results included', async () => {
    // Open a site from the results, then return by the breadcrumb or the side nav.
    const first = renderPage();
    fireEvent.change(screen.getByTestId('site-search-siteId'), { target: { value: '62-002' } });
    await searchAndWait();
    first.unmount();
    siteSearchApi.searchSites.mockClear();

    renderPage();

    expect(screen.getByTestId('site-search-siteId')).toHaveValue('62-002');
    await waitFor(() => {
      expect(screen.getByTestId('site-search-results')).toBeInTheDocument();
    });
    expect(siteSearchApi.searchSites).toHaveBeenCalledWith(
      expect.objectContaining({ siteId: '62-002' }),
      0,
      20,
      DEFAULT_ORDER,
    );
  });

  it('forgets it on Reset', async () => {
    const first = renderPage();
    fireEvent.change(screen.getByTestId('site-search-siteId'), { target: { value: '62-002' } });
    await searchAndWait();
    fireEvent.click(screen.getByTestId('site-search-reset'));
    first.unmount();

    renderPage();

    expect(screen.getByTestId('site-search-siteId')).toHaveValue('');
    expect(screen.queryByTestId('site-search-results')).not.toBeInTheDocument();
  });

  it('opens blank when what was saved cannot be read', () => {
    sessionStorage.setItem('cbr.siteSearch', '{not json');

    renderPage();

    expect(screen.getByTestId('site-search-siteId')).toHaveValue('');
    expect(screen.queryByTestId('site-search-results')).not.toBeInTheDocument();
  });
});
