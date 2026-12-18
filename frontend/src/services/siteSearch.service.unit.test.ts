import { describe, expect, it, vi } from 'vitest';

import { SiteSearchService } from './siteSearch.service';

import type { APIConfig } from '@/config/api/types';
import type { SiteSearchCriteria } from '@/pages/SiteSearch/types';

import { EMPTY_CRITERIA } from '@/pages/SiteSearch/types';

const config: APIConfig = {
  BASE: '/api',
  VERSION: '0',
  WITH_CREDENTIALS: false,
  CREDENTIALS: 'omit',
  TOKEN: undefined,
  USERNAME: undefined,
  PASSWORD: undefined,
  HEADERS: undefined,
  ENCODE_PATH: undefined,
};

const withMockedRequest = () => {
  const service = new SiteSearchService(config);
  const request = vi.fn().mockResolvedValue({
    data: { content: [], totalElements: 0, totalPages: 0, pageNumber: 0, pageSize: 20 },
    status: 200,
    statusText: 'OK',
    headers: {},
    config: {},
  });
  service.axiosInstance.request = request;
  return { service, request };
};

const urlOf = (request: ReturnType<typeof vi.fn>) => String(request.mock.calls[0][0].url);

const criteria = (overrides: Partial<SiteSearchCriteria> = {}): SiteSearchCriteria => ({
  ...EMPTY_CRITERIA,
  ...overrides,
});

describe('SiteSearchService', () => {
  it('never puts the maintainer label on the wire', async () => {
    // It exists so the combo box has something to display. What the server filters on is the pair
    // beside it, which travels on its own — sending the label would put a client's name in every
    // search URL to no effect.
    const { service, request } = withMockedRequest();

    await service.searchSites(
      criteria({
        maintainerLabel: 'CANFOR CORPORATION · Vancouver · 00001012-00',
        clientNumber: '00001012',
        clientLocationCode: '00',
      }),
      0,
      20,
    );

    const url = urlOf(request);
    expect(url).not.toContain('maintainerLabel');
    expect(url).not.toContain('CANFOR');
    expect(url).toContain('clientNumber=00001012');
    expect(url).toContain('clientLocationCode=00');
  });

  it('calls the search endpoint with paging', async () => {
    const { service, request } = withMockedRequest();

    await service.searchSites(criteria(), 2, 50);

    expect(urlOf(request)).toContain('/api/v1/sites/search?');
    expect(urlOf(request)).toContain('pageNumber=2');
    expect(urlOf(request)).toContain('pageSize=50');
  });

  it('sends only the criteria the user set', async () => {
    // Seventeen empty parameters are harmless to the server — it treats a blank as unset — but they
    // make the URL unreadable in a log or a network tab, which is where this gets debugged.
    const { service, request } = withMockedRequest();

    await service.searchSites(criteria({ siteId: '12345' }), 0, 20);

    expect(urlOf(request)).toContain('siteId=12345');
    expect(urlOf(request)).not.toContain('crossingName=');
    expect(urlOf(request)).not.toContain('forestFileId=');
  });

  it('trims a criterion rather than searching for the spaces', async () => {
    const { service, request } = withMockedRequest();

    await service.searchSites(criteria({ crossingName: '  Deadman  ' }), 0, 20);

    expect(urlOf(request)).toContain('crossingName=Deadman');
  });

  it('treats a whitespace-only criterion as unset', async () => {
    const { service, request } = withMockedRequest();

    await service.searchSites(criteria({ crossingName: '   ' }), 0, 20);

    expect(urlOf(request)).not.toContain('crossingName');
  });

  it("sends a multi-select's picks comma-separated, and nothing when none is ticked", async () => {
    const { service, request } = withMockedRequest();

    await service.searchSites(criteria({ siteStatusCode: ['ACT', 'BAR'], orgUnit: [] }), 0, 20);

    expect(decodeURIComponent(urlOf(request))).toContain('siteStatusCode=ACT,BAR');
    expect(urlOf(request)).not.toContain('orgUnit');
  });

  it('sends Incomplete data only when ticked, and Capital road only for Yes or No', async () => {
    const any = withMockedRequest();
    await any.service.searchSites(criteria({ capitalRoad: '', incomplete: false }), 0, 20);
    expect(urlOf(any.request)).not.toContain('capitalRoad');
    expect(urlOf(any.request)).not.toContain('incomplete');

    const yes = withMockedRequest();
    await yes.service.searchSites(criteria({ capitalRoad: 'true', incomplete: true }), 0, 20);
    expect(urlOf(yes.request)).toContain('capitalRoad=true');
    expect(urlOf(yes.request)).toContain('incomplete=true');

    const no = withMockedRequest();
    await no.service.searchSites(criteria({ capitalRoad: 'false' }), 0, 20);
    expect(urlOf(no.request)).toContain('capitalRoad=false');
  });
});
