import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page as browserPage } from 'vitest/browser';

import InspectionSearchPage from './index';

import type { OrgUnitOption } from '@/types/configuration';

import { multiSelectOptions, toggleMultiSelect } from '@/config/tests/multiSelect';

/** Inspection delete, switched on for these tests; one turns it off. */
/** The order a search asks for while no header is chosen: the visible default. */
const DEFAULT_ORDER = [{ column: 'SITE_ID', direction: 'ASC' }];

const features = vi.hoisted(() => ({ INSPECTION_DELETE_ENABLED: true }));
vi.mock('@/config/features', () => ({
  INSPECTION_DELETE_ENABLED: true,
  inspectionDeleteEnabled: () => features.INSPECTION_DELETE_ENABLED,
}));

const authorization = vi.hoisted(() => ({ isPeng: false }));
const api = vi.hoisted(() => ({
  getSiteStatusCodes: vi.fn(),
  getStructureInspectionStatusCodes: vi.fn(),
  getSpecialAccessCodes: vi.fn(),
  getSiteTypeCodes: vi.fn(),
  getStructureTypeClassCodes: vi.fn(),
  getInspectionTypeCodes: vi.fn(),
  getInspectionReportStatusCodes: vi.fn(),
  getForestDistricts: vi.fn(),
  getBusinessAreas: vi.fn(),
  getManagementAreas: vi.fn(),
  getInspectionReviewers: vi.fn(),
}));
const searchApi = vi.hoisted(() => ({
  searchInspections: vi.fn(),
  deleteInspection: vi.fn(),
}));

// The delete outcome is a toast, so the page reads the notification context. Mocked rather than
// wrapped in a real NotificationProvider so the assertions are on what the page asked to show, not
// on Carbon's rendering of it — which NotificationProvider's own test already covers.
const display = vi.hoisted(() => vi.fn());
vi.mock('@/context/notification/useNotification', () => ({
  useNotification: () => ({ display }),
}));

vi.mock('@/hooks/useAuthorization', () => ({
  useAuthorization: () => authorization,
}));

vi.mock('@/context/pageTitle/usePageTitle', () => ({
  usePageTitle: () => ({ setPageTitle: vi.fn(), pageTitle: '' }),
}));

// Mocked at the service rather than at the hook, so the query keys, the fallback to an empty list
// and the error branch are all exercised by these tests instead of being stubbed past.
vi.mock('@/services/APIs', () => ({
  default: { configuration: api, inspectionSearch: searchApi },
}));

const renderPage = (isPeng = false) => {
  authorization.isPeng = isPeng;
  // retry: false so a rejected lookup surfaces immediately; the app's own default already disables
  // retries, but a test should not depend on that staying true.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <InspectionSearchPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

const districts: OrgUnitOption[] = [
  { orgUnitNo: '10', orgUnitCode: 'DPG', orgUnitName: 'Prince George Natural Resource District' },
  { orgUnitNo: '20', orgUnitCode: 'DCK', orgUnitName: 'Chilliwack Natural Resource District' },
];

const areas: OrgUnitOption[] = [
  { orgUnitNo: '11', orgUnitCode: 'DVA', orgUnitName: 'Vanderhoof Forest District' },
];

/** One page of results, shaped as the backend's PagedResponse. */
const page = (content: unknown[], totalElements = content.length) => ({
  content,
  totalElements,
  totalPages: Math.max(Math.ceil(totalElements / 20), 1),
  pageNumber: 0,
  pageSize: 20,
});

const inspectionRow = {
  id: '42',
  inspectionDate: '2026-06-15',
  inspectionReportStatusCode: 'SUB',
  inspectionReportStatusDescription: 'Submitted',
  siteAtTimeOfInspection: 'SITE-1',
  structureName: 'BR000001',
  orgUnitCode: 'DPG',
  orgUnitName: 'Prince George Natural Resource District',
  forestServiceRoad: 'Deadman FSR',
  pointOfCommencementDistance: '12.50',
  crossingName: 'Deadman Creek',
  forestFileId: 'R00123',
  roadSectionId: '01',
};

beforeEach(() => {
  Object.values(api).forEach((fn) => {
    fn.mockReset();
    fn.mockResolvedValue([]);
  });
  searchApi.searchInspections.mockReset();
  searchApi.searchInspections.mockResolvedValue(page([]));
  searchApi.deleteInspection.mockReset();
  searchApi.deleteInspection.mockResolvedValue(undefined);
  // Shared across tests because vi.hoisted runs once — without this a "was a toast shown"
  // assertion passes on a call the previous test made.
  display.mockClear();
});

const search = () => fireEvent.click(screen.getByTestId('inspection-search-submit'));
const type = (field: string, value: string) =>
  fireEvent.change(screen.getByTestId(`inspection-search-${field}`), { target: { value } });
const box = (field: string) => screen.getByTestId(`inspection-search-${field}`) as HTMLInputElement;

/** The day cells of whichever calendar is currently open, ignoring the neighbouring months. */
const openCalendarDays = () => {
  const calendars = document.querySelectorAll('.flatpickr-calendar.open');
  const calendar = calendars[calendars.length - 1];
  return Array.from(
    calendar.querySelectorAll<HTMLElement>('.flatpickr-day:not(.prevMonthDay):not(.nextMonthDay)'),
  );
};

describe('InspectionSearchPage — criteria form', () => {
  it('offers every criterion the legacy form does', () => {
    // Field-for-field with inspection_search.jsp. A missing criterion is a search someone can no
    // longer run, and there is no error to notice — the form just quietly does less.
    renderPage();

    for (const field of [
      'siteId',
      'structureName',
      'structureTypeClassCode',
      'inspectionTypeCode',
      'inspectionReportStatusCode',
      'forestFileId',
      'roadSectionId',
      'forestServiceRoad',
      'inspectionDateStart',
      'inspectionDateEnd',
      'orgUnitNo',
      'managementOrgUnitNo',
      'businessAreaOrgUnitNo',
      'inspectorName',
      'reviewerUserId',
      'closeProximity',
      'mostRecentInspections',
      'findChangedReviewed',
      'findMovedStructures',
    ]) {
      expect(screen.getByTestId(`inspection-search-${field}`)).toBeInTheDocument();
    }
  });

  it('offers the inspection reviewers by name, and searches on the chosen one', async () => {
    api.getInspectionReviewers.mockResolvedValue([
      { userId: 'IDIR\\AADAMS', displayName: 'Adams, Al' },
      { userId: 'IDIR\\JSMITH', displayName: 'Smith, Jane' },
    ]);
    renderPage();

    const reviewedBy = screen.getByTestId('inspection-search-reviewerUserId');
    await waitFor(() =>
      expect(
        within(reviewedBy)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(['All', 'Adams, Al', 'Smith, Jane']),
    );
    expect(reviewedBy).toBeEnabled();

    type('reviewerUserId', 'IDIR\\JSMITH');
    search();

    expect(searchApi.searchInspections).toHaveBeenCalledWith(
      expect.objectContaining({ reviewerUserId: 'IDIR\\JSMITH' }),
      0,
      20,
      DEFAULT_ORDER,
    );
  });

  it('leaves Reviewed By usable when there are no reviewers to list', async () => {
    // The backend answers an empty list when CSS cannot be reached; the search still works.
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('inspection-search-inspectionTypeCode')).toBeEnabled();
    });
    expect(screen.getByTestId('inspection-search-reviewerUserId')).toBeEnabled();
  });

  it('leaves every filter usable once loaded', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('inspection-search-inspectionTypeCode')).toBeEnabled();
    });
    expect(screen.getByTestId('inspection-search-siteId')).toBeEnabled();
  });

  it('is not badged as under construction, because it works', async () => {
    // The badge tells users not to trust what they are seeing. Searching, paging, sorting and
    // deleting all run against real endpoints now, so it would be saying something untrue about
    // results that are correct.
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Inspection Search')).toBeInTheDocument();
    });
    expect(screen.queryByText(/under construction/i)).toBeNull();
  });

  it('does not offer Road Responsibility', () => {
    // The legacy form still carries the property, but the block that renders it is commented out in
    // the JSP, so no user has been able to set it for years. Porting it would add a criterion the
    // screen it came from does not have.
    renderPage();

    expect(screen.queryByTestId('inspection-search-roadResponsibilityCode')).toBeNull();
  });

  it('offers the yes/no filters as checkboxes, one per column on the last row', async () => {
    // Checkboxes rather than toggles: they apply on Search, where a toggle reads as acting at once.
    await browserPage.viewport(1600, 900);
    renderPage();

    const labels = [
      'Only structures needing a close proximity inspection',
      'Only the latest inspection of each structure',
      'Only inspections reopened after review',
      'Include structures previously at this site',
    ];
    const boxes = labels.map((name) => screen.getByRole('checkbox', { name }));
    expect(screen.queryByRole('switch')).toBeNull();

    // Four columns, one row: the same top, left to right.
    const rects = boxes.map((box) => box.closest('.cds--form-item')!.getBoundingClientRect());
    expect(new Set(rects.map((rect) => Math.round(rect.top))).size).toBe(1);
    expect(rects.map((rect) => rect.left)).toEqual(
      [...rects.map((rect) => rect.left)].sort((x, y) => x - y),
    );

    await userEvent.click(boxes[1]);
    expect(boxes[1]).toBeChecked();
  });

  it('has no breadcrumb, and says what the page is for', async () => {
    renderPage();

    expect(await screen.findByText('Find inspections and check their status')).toBeInTheDocument();
    expect(document.querySelector('.cds--breadcrumb')).toBeNull();
  });

  it('offers Clear all and Search, small, at the end', () => {
    renderPage();

    const clear = screen.getByTestId('inspection-search-reset');
    expect(clear).toHaveTextContent('Clear all');
    expect(clear).toHaveClass('cds--btn--tertiary', 'cds--btn--sm');
    expect(screen.getByTestId('inspection-search-submit')).toHaveClass('cds--btn--sm');
  });

  it('offers no Sort By on the form — the results headers sort instead', () => {
    // Legacy's radio picked one of two fixed orders. Its default is still the order a search
    // answers with; every other order is a header click away.
    renderPage();

    expect(screen.queryByText('Sort By')).not.toBeInTheDocument();
    expect(document.querySelector('.cds--radio-button-group')).toBeNull();
  });
});

describe('InspectionSearchPage — validation', () => {
  it('does not search while the road holds text not picked from its list', async () => {
    // Two characters: too short to look anything up, still not a road.
    renderPage();
    const road = screen.getByRole('combobox', { name: 'Forest service road' });
    await userEvent.type(road, 'bi');

    search();

    expect(await screen.findByText('Select a road from the list')).toBeInTheDocument();
    expect(road).toHaveValue('bi');
    await waitFor(() => expect(road).toHaveFocus());
    expect(searchApi.searchInspections).not.toHaveBeenCalled();
  });

  it('keeps "Include structures previously at this site" unavailable without a Site #', async () => {
    renderPage();
    const previously = screen.getByRole('checkbox', {
      name: 'Include structures previously at this site',
    });
    expect(previously).toHaveAttribute('aria-disabled', 'true');
    expect(previously).toHaveAccessibleDescription('Enter a site # first');
    // Focusable, but cannot be ticked.
    expect(previously).not.toHaveAttribute('disabled');
    await userEvent.click(previously);
    expect(previously).not.toBeChecked();

    fireEvent.change(screen.getByTestId('inspection-search-siteId'), { target: { value: '123' } });
    expect(previously).not.toHaveAttribute('aria-disabled');
    expect(screen.queryByText('Enter a site # first')).toBeNull();
    await userEvent.click(previously);
    expect(previously).toBeChecked();

    // Site # cleared: unticked, and unavailable again.
    fireEvent.change(screen.getByTestId('inspection-search-siteId'), { target: { value: '' } });
    expect(previously).not.toBeChecked();
    expect(previously).toHaveAttribute('aria-disabled', 'true');
  });

  it('runs an unfiltered search rather than refusing it, as Site Search does', async () => {
    // Legacy refuses this on all five of its search forms with errors.search.select, because its
    // query was unpaginated and "no criteria" meant every inspection in the province at once. The
    // search is paged server-side now, so "show me everything, twenty at a time" is an ordinary
    // request — and the two search screens in this app must agree about it.
    renderPage();

    search();

    expect(await screen.findByTestId('inspection-search-empty')).toBeInTheDocument();
    expect(searchApi.searchInspections).toHaveBeenCalled();
  });

  it('rejects a month that is not yyyy/mm, on the box that holds it', () => {
    renderPage();

    type('inspectionDateStart', '2026-01');
    search();

    expect(screen.getByText('Enter a month as yyyy/mm, e.g. 2026/01')).toBeInTheDocument();
    expect(searchApi.searchInspections).not.toHaveBeenCalled();
  });

  it('accepts a one-digit month, which the legacy SimpleDateFormat also accepts', () => {
    renderPage();

    type('inspectionDateStart', '2026/1');
    search();

    expect(screen.queryByText('Enter a month as yyyy/mm, e.g. 2026/01')).toBeNull();
    expect(searchApi.searchInspections).toHaveBeenCalled();
  });

  it('fills the month from the calendar, discarding the day', async () => {
    // The criterion is a month, so the day the calendar makes the user choose is not kept. Legacy's
    // popup was formatted yyyy/MM and threw the day away too.
    const user = userEvent.setup();
    renderPage();

    await user.click(box('inspectionDateStart'));
    await user.click(openCalendarDays()[9]);

    expect(box('inspectionDateStart').value).toMatch(/^\d{4}\/(0[1-9]|1[0-2])$/);
  });

  it('lets one end of the range stand on its own', async () => {
    // "Everything from this month onwards" is a whole criterion. Carbon's range picker treats a
    // lone month as an unfinished gesture and clears it on the next click outside, which is why
    // this is two single pickers rather than one range.
    const user = userEvent.setup();
    renderPage();

    await user.click(box('inspectionDateStart'));
    await user.click(openCalendarDays()[9]);
    await user.click(document.body);

    expect(box('inspectionDateStart').value).toMatch(/^\d{4}\/(0[1-9]|1[0-2])$/);
    expect(box('inspectionDateEnd').value).toBe('');
  });

  it('keeps a month that is only half typed', async () => {
    // The calendar is told about a month only once it is one. Handing it "2026/0" would have it
    // blank the box mid-keystroke, because flatpickr answers an unreadable value by erasing it.
    const user = userEvent.setup();
    renderPage();

    await user.click(box('inspectionDateStart'));
    await user.keyboard('2026/0');

    expect(box('inspectionDateStart').value).toBe('2026/0');
  });

  it('pads a one-digit month once the box is left', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(box('inspectionDateStart'));
    await user.keyboard('2026/3');
    await user.click(document.body);

    expect(box('inspectionDateStart').value).toBe('2026/03');
  });

  it('keeps text that is not a month once the box is left, and refuses it there', async () => {
    // flatpickr empties a box it cannot read when it is left. Kept instead (useTypedDates): erased,
    // the search would run without the filter the user meant, and nothing would say so.
    const user = userEvent.setup();
    renderPage();

    await user.click(box('inspectionDateStart'));
    await user.keyboard('2026-1');
    await user.click(document.body);

    expect(box('inspectionDateStart').value).toBe('2026-1');
    expect(screen.getByText('Enter a month as yyyy/mm, e.g. 2026/01')).toBeInTheDocument();
    search();
    expect(searchApi.searchInspections).not.toHaveBeenCalled();
  });

  it('empties kept text on Clear all', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(box('inspectionDateStart'));
    await user.keyboard('2026-1');
    await user.click(document.body);
    fireEvent.click(screen.getByTestId('inspection-search-reset'));

    await waitFor(() => expect(box('inspectionDateStart').value).toBe(''));
    expect(screen.queryByText('Enter a month as yyyy/mm, e.g. 2026/01')).toBeNull();
  });

  it('empties the criterion when the box is emptied on purpose', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(box('inspectionDateStart'));
    await user.keyboard('2026-1');
    await user.clear(box('inspectionDateStart'));
    await user.click(document.body);
    search();

    expect(box('inspectionDateStart').value).toBe('');
    expect(searchApi.searchInspections).toHaveBeenCalledWith(
      expect.objectContaining({ inspectionDateStart: '' }),
      0,
      20,
      DEFAULT_ORDER,
    );
  });

  it('rejects a range that ends before it starts', () => {
    // Legacy accepts this and turns it into a BETWEEN that cannot match, so the screen reports no
    // inspections — indistinguishable from a month with none in it.
    renderPage();

    type('inspectionDateStart', '2026/06');
    type('inspectionDateEnd', '2026/01');
    search();

    expect(screen.getByText('Must be on or after Inspection date from')).toBeInTheDocument();
    expect(searchApi.searchInspections).not.toHaveBeenCalled();
  });
});

describe('InspectionSearchPage — searching', () => {
  it('shows the results block only once a search has run', async () => {
    renderPage();

    expect(screen.queryByTestId('inspection-search-results')).toBeNull();
    expect(screen.queryByTestId('inspection-search-loading')).toBeNull();

    type('siteId', '12345');
    search();

    // The table is preceded by its own loading state now that a request is really made, so this
    // waits rather than asserting straight through it.
    expect(await screen.findByTestId('inspection-search-empty')).toBeInTheDocument();
  });

  it('sends the submitted criteria to the endpoint, not the live form state', async () => {
    renderPage();

    type('siteId', '12345');
    search();
    await screen.findByTestId('inspection-search-empty');
    // Editing after the search must not re-run it: the results on screen belong to what was
    // submitted, and a keystroke changing them under the user would be worse than stale.
    type('siteId', '99999');

    expect(searchApi.searchInspections).toHaveBeenCalledTimes(1);
    expect(searchApi.searchInspections).toHaveBeenCalledWith(
      expect.objectContaining({ siteId: '12345' }),
      0,
      20,
      DEFAULT_ORDER,
    );
  });

  it('renders the rows the endpoint returned', async () => {
    searchApi.searchInspections.mockResolvedValue(page([inspectionRow]));
    renderPage();

    type('siteId', '12345');
    search();

    await screen.findByTestId('inspection-search-results');
    expect(screen.getByText('BR000001')).toBeInTheDocument();
    // The application's date format, the same one every other screen uses.
    expect(screen.getByText('2026/06/15')).toBeInTheDocument();
    expect(screen.getByText('Submitted')).toBeInTheDocument();
  });

  it('asks for a zero-based page, because Carbon counts from one and the backend does not', async () => {
    searchApi.searchInspections.mockResolvedValue(page([inspectionRow], 100));
    renderPage();
    type('siteId', '12345');
    search();
    await screen.findByTestId('inspection-search-results');

    fireEvent.click(screen.getByLabelText('Next page'));

    await waitFor(() => {
      expect(searchApi.searchInspections).toHaveBeenLastCalledWith(
        expect.objectContaining({ siteId: '12345' }),
        1,
        20,
        DEFAULT_ORDER,
      );
    });
  });

  it('says the search failed rather than showing an empty table', async () => {
    // An empty table and a failed request look identical to a user, and one of them means "try
    // again". The results component is not rendered at all in this branch.
    searchApi.searchInspections.mockRejectedValue(new Error('boom'));
    renderPage();

    type('siteId', '12345');
    search();

    expect(await screen.findByTestId('inspection-search-error')).toBeInTheDocument();
    expect(screen.queryByTestId('inspection-search-results')).toBeNull();
  });

  it('puts the results away again when the form is cleared', () => {
    renderPage();
    type('siteId', '12345');
    search();

    fireEvent.click(screen.getByTestId('inspection-search-reset'));

    expect(screen.queryByTestId('inspection-search-results')).toBeNull();
    expect(screen.getByTestId('inspection-search-siteId')).toHaveValue('');
  });
});

describe('InspectionSearchPage — reference data', () => {
  it('fills Forest District from the configuration endpoint', async () => {
    api.getForestDistricts.mockResolvedValue(districts);
    renderPage();

    await waitFor(async () => {
      expect(await multiSelectOptions('inspection-search-orgUnitNo')).toContain(
        'DPG - Prince George Natural Resource District',
      );
    });
  });

  it('fills every code-table filter from its own endpoint', async () => {
    // Four lists of the same shape, read through four hooks, assembled into one object. Crossing
    // two of them over compiles and renders a perfectly plausible form, so each stub carries a
    // value that says where it came from.
    api.getStructureTypeClassCodes.mockResolvedValue([
      { code: 'BRIDGE', description: 'Forest service bridge' },
    ]);
    api.getInspectionTypeCodes.mockResolvedValue([{ code: 'ROUT', description: 'Routine' }]);
    api.getInspectionReportStatusCodes.mockResolvedValue([
      { code: 'SUB', description: 'Submitted' },
    ]);
    api.getBusinessAreas.mockResolvedValue([
      { orgUnitNo: '1833', orgUnitCode: 'TBA', orgUnitName: 'Babine Business Area' },
    ]);
    renderPage();

    await waitFor(async () => {
      expect(await multiSelectOptions('inspection-search-structureTypeClassCode')).toEqual([
        'BRIDGE - Forest service bridge',
      ]);
    });
    expect(screen.getByTestId('inspection-search-inspectionTypeCode')).toMatchTextContent(
      'ROUT - Routine',
    );
    expect(await multiSelectOptions('inspection-search-inspectionReportStatusCode')).toEqual([
      'SUB - Submitted',
    ]);
    // In name order: "Babine Business Area" before "Is null".
    expect(await multiSelectOptions('inspection-search-businessAreaOrgUnitNo')).toEqual([
      'TBA - Babine Business Area',
      'Is null',
    ]);
  });

  it('offers the offline and accepted statuses a data-entry form would hide', async () => {
    // OFL is machine-set by the offline checkout and ACC is an expired status that saving rewrites
    // to RVD — so both are unsettable, and both sit on rows this screen exists to find. The backend
    // returns them for that reason; the form must not filter them back out.
    api.getInspectionReportStatusCodes.mockResolvedValue([
      { code: 'ACC', description: 'Accepted' },
      { code: 'OFL', description: 'Offline' },
    ]);
    renderPage();

    await waitFor(async () => {
      expect(await multiSelectOptions('inspection-search-inspectionReportStatusCode')).toEqual([
        'ACC - Accepted',
        'OFL - Offline',
      ]);
    });
  });

  it('searches on every status ticked', async () => {
    api.getInspectionReportStatusCodes.mockResolvedValue([
      { code: 'SUB', description: 'Submitted' },
      { code: 'RVD', description: 'Reviewed' },
    ]);
    renderPage();
    await waitFor(async () => {
      expect(await multiSelectOptions('inspection-search-inspectionReportStatusCode')).toHaveLength(
        2,
      );
    });

    await toggleMultiSelect(
      'inspection-search-inspectionReportStatusCode',
      'SUB - Submitted',
      'RVD - Reviewed',
    );
    search();

    await waitFor(() => {
      expect(searchApi.searchInspections).toHaveBeenLastCalledWith(
        expect.objectContaining({ inspectionReportStatusCode: ['SUB', 'RVD'] }),
        0,
        20,
        DEFAULT_ORDER,
      );
    });
  });

  it('loads management areas for the chosen district, and not before', async () => {
    api.getForestDistricts.mockResolvedValue(districts);
    api.getManagementAreas.mockResolvedValue(areas);
    renderPage();

    await waitFor(async () => {
      expect(await multiSelectOptions('inspection-search-orgUnitNo')).toHaveLength(2);
    });
    expect(api.getManagementAreas).not.toHaveBeenCalled();

    await toggleMultiSelect(
      'inspection-search-orgUnitNo',
      'DPG - Prince George Natural Resource District',
    );

    await waitFor(() => expect(api.getManagementAreas).toHaveBeenCalledWith('10'));
  });

  it('drops the chosen management areas when a district is removed', async () => {
    api.getForestDistricts.mockResolvedValue(districts);
    api.getManagementAreas.mockResolvedValue(areas);
    renderPage();

    await waitFor(async () => {
      expect(await multiSelectOptions('inspection-search-orgUnitNo')).toHaveLength(2);
    });
    await toggleMultiSelect(
      'inspection-search-orgUnitNo',
      'DPG - Prince George Natural Resource District',
    );
    await waitFor(async () => {
      expect(await multiSelectOptions('inspection-search-managementOrgUnitNo')).toEqual([
        'DVA - Vanderhoof Forest District',
      ]);
    });
    await toggleMultiSelect(
      'inspection-search-managementOrgUnitNo',
      'DVA - Vanderhoof Forest District',
    );

    await toggleMultiSelect(
      'inspection-search-orgUnitNo',
      'DCK - Chilliwack Natural Resource District',
      'DPG - Prince George Natural Resource District',
    );
    search();

    // Left alone it would submit a management area that is not in the list the user can now see — a
    // filter they cannot tell is applied.
    await waitFor(() => {
      expect(searchApi.searchInspections).toHaveBeenLastCalledWith(
        expect.objectContaining({ orgUnitNo: ['20'], managementOrgUnitNo: [] }),
        0,
        20,
        DEFAULT_ORDER,
      );
    });
  });

  it('says which filters are missing when a lookup fails, and still lets the search run', async () => {
    api.getForestDistricts.mockRejectedValue(new Error('boom'));
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('inspection-search-codes-error')).toBeInTheDocument();
    });

    type('siteId', '12345');
    search();

    expect(await screen.findByTestId('inspection-search-empty')).toBeInTheDocument();
  });
});

describe('InspectionSearchPage — deleting an offline inspection', () => {
  const offlineRow = {
    ...inspectionRow,
    inspectionReportStatusCode: 'OFL',
    inspectionReportStatusDescription: 'Offline',
  };

  /** Search, then press the delete icon on the one offline row, so the dialog is open. */
  const openDeleteConfirmation = async () => {
    searchApi.searchInspections.mockResolvedValue(page([offlineRow]));
    renderPage(true);
    type('siteId', '12345');
    search();
    await screen.findByTestId('inspection-search-results');

    fireEvent.click(screen.getByTestId(`inspection-delete-${offlineRow.id}`));
    await screen.findByText(/This action cannot be undone\./);
  };

  it('asks before deleting, naming the inspection: it is marked Deleted, for good', async () => {
    await openDeleteConfirmation();

    expect(
      screen.getByRole('dialog', { name: `Delete offline inspection ${offlineRow.id}?` }),
    ).toBeInTheDocument();
    expect(screen.getByText(/cannot be undone/)).toBeInTheDocument();
    expect(searchApi.deleteInspection).not.toHaveBeenCalled();
  });

  it('does not delete when the dialog is cancelled', async () => {
    await openDeleteConfirmation();

    fireEvent.click(screen.getByText('Cancel'));

    expect(searchApi.deleteInspection).not.toHaveBeenCalled();
  });

  it('deletes on confirm and says so', async () => {
    await openDeleteConfirmation();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(searchApi.deleteInspection).toHaveBeenCalledWith(offlineRow.id));
    const notice = await screen.findByTestId('inspection-search-notice');
    expect(notice).toMatchTextContent(`Inspection ${offlineRow.id} deleted`);
    expect(display).not.toHaveBeenCalled();
  });

  it('re-runs the search afterwards, so the total and the paging stay honest', async () => {
    // Dropping the row locally would leave "1 match" over an empty table. Refetching is one
    // request and cannot disagree with the server.
    await openDeleteConfirmation();
    const searchesBefore = searchApi.searchInspections.mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(searchApi.searchInspections.mock.calls.length).toBeGreaterThan(searchesBefore);
    });
  });

  it('shows the server’s reason when the delete is refused', async () => {
    // A 409 means the inspection stopped being offline while the results were on screen. The status
    // it names is the only way the user learns that — the table they are looking at is stale.
    searchApi.deleteInspection.mockRejectedValue({
      body: { detail: 'Inspection 42 is SUB and cannot be deleted.' },
    });
    await openDeleteConfirmation();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    const notice = await screen.findByTestId('inspection-search-notice');
    expect(notice).toHaveAttribute('role', 'alert');
    expect(notice).toMatchTextContent(
      /Inspection 42 was not deleted\s*Inspection 42 is SUB and cannot be deleted\./,
    );
  });

  it('falls back to its own wording when the failure carries no explanation', async () => {
    searchApi.deleteInspection.mockRejectedValue({ body: null });
    await openDeleteConfirmation();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByTestId('inspection-search-notice')).toMatchTextContent(
      /could not be deleted/i,
    );
  });

  it('offers no delete at all to a user without the capability', async () => {
    // Legacy wraps the control in <cbr:authorize grantedAction="/deleteInspection">. The backend
    // refuses as well; this is the half that stops the action being offered in the first place.
    searchApi.searchInspections.mockResolvedValue(page([offlineRow]));
    renderPage(false);
    type('siteId', '12345');
    search();
    await screen.findByTestId('inspection-search-results');

    expect(screen.queryByTestId(`inspection-delete-${offlineRow.id}`)).toBeNull();
  });

  it('offers no delete while the switch is off, even to a P.Eng on an offline row', async () => {
    features.INSPECTION_DELETE_ENABLED = false;
    try {
      searchApi.searchInspections.mockResolvedValue(page([offlineRow]));
      renderPage(true);
      type('siteId', '12345');
      search();
      await screen.findByTestId('inspection-search-results');

      expect(screen.queryByTestId(`inspection-delete-${offlineRow.id}`)).toBeNull();
    } finally {
      features.INSPECTION_DELETE_ENABLED = true;
    }
  });

  it('offers no delete on a row that is not offline', async () => {
    // Search offers delete on an Offline row only, which has no page of its own; any other
    // inspection is deleted from the ⋯ on its page.
    searchApi.searchInspections.mockResolvedValue(page([inspectionRow]));
    renderPage(true);
    type('siteId', '12345');
    search();
    await screen.findByTestId('inspection-search-results');

    expect(screen.queryByTestId(`inspection-delete-${inspectionRow.id}`)).toBeNull();
  });
});

describe('InspectionSearchPage — sorting by a header', () => {
  // Carbon puts a sortable header's own props on the button inside it, so the test id is the button.
  // Found rather than got: while a page loads the table is a skeleton, with no headers to click.
  const sortBy = async (column: string) => {
    fireEvent.click(await screen.findByTestId(`inspection-search-sort-${column}`));
    await screen.findByTestId('inspection-search-results');
  };

  const searchSomething = async () => {
    searchApi.searchInspections.mockResolvedValue(page([inspectionRow], 100));
    renderPage();
    type('siteId', '12345');
    search();
    await screen.findByTestId('inspection-search-results');
  };

  it("sorts by Forest Service Road on the server, LRMOPS's name looked up for every match", async () => {
    await searchSomething();

    await sortBy('FOREST_SERVICE_ROAD');

    await waitFor(() => {
      expect(searchApi.searchInspections).toHaveBeenLastCalledWith(expect.anything(), 0, 20, [
        { column: 'FOREST_SERVICE_ROAD', direction: 'ASC' },
      ]);
    });
  });

  it('asks the server to sort every match, not the rows on screen', async () => {
    await searchSomething();

    await sortBy('INSPECTION_DATE');

    await waitFor(() => {
      expect(searchApi.searchInspections).toHaveBeenLastCalledWith(expect.anything(), 0, 20, [
        {
          column: 'INSPECTION_DATE',
          direction: 'ASC',
        },
      ]);
    });
  });

  it('turns descending on a second click and back to the default on a third', async () => {
    await searchSomething();

    await sortBy('STRUCTURE_NAME');
    await sortBy('STRUCTURE_NAME');
    await waitFor(() => {
      expect(searchApi.searchInspections).toHaveBeenLastCalledWith(expect.anything(), 0, 20, [
        {
          column: 'STRUCTURE_NAME',
          direction: 'DESC',
        },
      ]);
    });

    await sortBy('STRUCTURE_NAME');
    await waitFor(() => {
      expect(searchApi.searchInspections).toHaveBeenLastCalledWith(
        expect.anything(),
        0,
        20,
        DEFAULT_ORDER,
      );
    });
  });

  it('goes back to page one when the order changes', async () => {
    await searchSomething();
    fireEvent.click(screen.getByLabelText('Next page'));
    await waitFor(() => {
      expect(searchApi.searchInspections).toHaveBeenLastCalledWith(
        expect.anything(),
        1,
        20,
        DEFAULT_ORDER,
      );
    });

    await sortBy('STATUS');

    await waitFor(() => {
      expect(searchApi.searchInspections).toHaveBeenLastCalledWith(expect.anything(), 0, 20, [
        {
          column: 'STATUS',
          direction: 'ASC',
        },
      ]);
    });
  });

  it('does not offer to sort the Actions column', async () => {
    searchApi.searchInspections.mockResolvedValue(page([inspectionRow], 1));
    renderPage(true);
    search();
    await screen.findByTestId('inspection-search-results');

    const actions = screen
      .getAllByRole('columnheader')
      .find((cell) => cell.textContent === 'Actions') as HTMLElement;
    expect(within(actions).queryByRole('button')).not.toBeInTheDocument();
  });
});
