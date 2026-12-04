import { describe, expect, it, vi } from 'vitest';

import { StructureSearchService } from './structureSearch.service';

import type { APIConfig } from '@/config/api/types';
import type { StructureSearchCriteria } from '@/pages/StructureSearch/types';

import { EMPTY_CRITERIA } from '@/pages/StructureSearch/types';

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
  const service = new StructureSearchService(config);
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

const criteria = (overrides: Partial<StructureSearchCriteria> = {}): StructureSearchCriteria => ({
  ...EMPTY_CRITERIA,
  ...overrides,
});

describe('StructureSearchService', () => {
  it('calls the search endpoint with paging', async () => {
    const { service, request } = withMockedRequest();

    await service.searchStructures(criteria(), 2, 50);

    expect(urlOf(request)).toContain('/api/v1/structures/search?');
    expect(urlOf(request)).toContain('pageNumber=2');
    expect(urlOf(request)).toContain('pageSize=50');
  });

  it('sends only the criteria the user set, trimmed', async () => {
    const { service, request } = withMockedRequest();

    await service.searchStructures(criteria({ structureName: ' B100 ' }), 0, 20);

    expect(urlOf(request)).toContain('structureName=B100&');
    expect(urlOf(request)).not.toContain('crossingName=');
  });

  it('sends a toggle only when it is on', async () => {
    // Each is a one-way filter: off means no filter, so `false` and absent mean the same thing.
    const { service, request } = withMockedRequest();

    await service.searchStructures(criteria({ includeArchived: true }), 0, 20);

    expect(urlOf(request)).toContain('includeArchived=true');
    expect(urlOf(request)).not.toContain('downrated');
    expect(urlOf(request)).not.toContain('portableStructure');
  });

  it('never puts the maintainer label on the wire', async () => {
    const { service, request } = withMockedRequest();

    await service.searchStructures(
      criteria({ maintainerLabel: 'CANFOR CORPORATION', clientNumber: '00001012' }),
      0,
      20,
    );

    expect(urlOf(request)).not.toContain('maintainerLabel');
    expect(urlOf(request)).toContain('clientNumber=00001012');
  });

  it('sends the sort only when a header was chosen', async () => {
    const { service, request } = withMockedRequest();

    await service.searchStructures(criteria(), 0, 20, [
      { column: 'MAINTAINER', direction: 'DESC' },
    ]);

    expect(urlOf(request)).toContain('sortBy=MAINTAINER');
    expect(urlOf(request)).toContain('sortDirection=DESC');
  });

  it('leaves the sort off for legacy order', async () => {
    const { service, request } = withMockedRequest();

    await service.searchStructures(criteria(), 0, 20);

    expect(urlOf(request)).not.toContain('sortBy');
  });

  it('archives with one PUT, carrying the ids as numbers', async () => {
    const { service, request } = withMockedRequest();

    await service.archiveStructures(['12', '345']);

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'PUT',
        url: '/api/v1/structures/archive',
        data: { structureIds: [12, 345] },
      }),
    );
  });

  it('deletes one structure by id', async () => {
    const { service, request } = withMockedRequest();

    await service.deleteStructure('12');

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'DELETE', url: '/api/v1/structures/12' }),
    );
  });

  it('reads one structure by id', async () => {
    const { service, request } = withMockedRequest();

    await service.getStructure('7');

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', url: '/api/v1/structures/7' }),
    );
  });

  it("reads a structure's spans and piers", async () => {
    const { service, request } = withMockedRequest();

    await service.getSpansAndPiers('7');

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', url: '/api/v1/structures/7/spans-and-piers' }),
    );
  });

  it("reads a structure's document folders, those from before the superstructure when asked", async () => {
    const { service, request } = withMockedRequest();

    await service.getDocumentFolders('7', true);

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        url: expect.stringMatching(
          /^\/api\/v1\/structures\/7\/documents\/folders\?includeBeforeInstall=true$/,
        ),
      }),
    );
  });

  it("reads a page of one folder's files", async () => {
    const { service, request } = withMockedRequest();

    await service.getDocumentFolderFiles('7', 'structure', false, 2, 20);

    const { url } = request.mock.calls[0][0] as { url: string };
    expect(url).toMatch(/^\/api\/v1\/structures\/7\/documents\/folders\/structure\/files\?/);
    expect(url).toContain('pageNumber=2');
    expect(url).toContain('pageSize=20');
    expect(url).toContain('includeBeforeInstall=false');
  });

  it("reads a photo's thumbnail as a blob", async () => {
    const { service, request } = withMockedRequest();

    await service.getDocumentThumbnail('7', '12');

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        url: '/api/v1/structures/7/documents/12/thumbnail',
        responseType: 'blob',
      }),
    );
  });

  it("reads one document's file as a blob", async () => {
    const { service, request } = withMockedRequest();

    await service.getDocumentFile('7', '12');

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        url: '/api/v1/structures/7/documents/12/file',
        responseType: 'blob',
      }),
    );
  });

  it("reads a structure's inspection schedule", async () => {
    const { service, request } = withMockedRequest();

    await service.getInspectionSchedule('7');

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', url: '/api/v1/structures/7/inspection-schedule' }),
    );
  });

  it("reads a page of a structure's inspections", async () => {
    const { service, request } = withMockedRequest();

    await service.getStructureInspections('7', 1, 10, true);

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        url: '/api/v1/structures/7/inspections?pageNumber=1&pageSize=10&includeBeforeInstall=true',
      }),
    );
  });

  it("reads a page of a structure's repairs", async () => {
    const { service, request } = withMockedRequest();

    await service.getStructureRepairs('7', 'ALL', 2, 10, true);

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        url: '/api/v1/structures/7/repairs?view=ALL&pageNumber=2&pageSize=10&includeBeforeInstall=true',
      }),
    );
  });

  it("reads a page of a structure's monitoring items", async () => {
    const { service, request } = withMockedRequest();

    await service.getStructureMonitors('7', 'OUTSTANDING', 0, 10, false);

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        url: '/api/v1/structures/7/monitors?view=OUTSTANDING&pageNumber=0&pageSize=10&includeBeforeInstall=false',
      }),
    );
  });

  it("sends the header a structure's repairs and monitoring items are sorted by", async () => {
    const { service, request } = withMockedRequest();

    await service.getStructureRepairs('7', 'ALL', 0, 10, false, undefined, [
      {
        column: 'PRIORITY',
        direction: 'DESC',
      },
    ]);
    await service.getStructureMonitors('7', 'CURRENT', 0, 10, false, '41', [
      {
        column: 'FREQUENCY',
        direction: 'ASC',
      },
    ]);
    await service.getStructureInspections('7', 0, 10, true, [
      {
        column: 'REVIEWED_BY',
        direction: 'DESC',
      },
    ]);

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/api/v1/structures/7/repairs?view=ALL&pageNumber=0&pageSize=10&includeBeforeInstall=false&sortBy=PRIORITY&sortDirection=DESC',
      }),
    );
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/api/v1/structures/7/monitors?view=CURRENT&pageNumber=0&pageSize=10&includeBeforeInstall=false&inspectionId=41&sortBy=FREQUENCY&sortDirection=ASC',
      }),
    );
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/api/v1/structures/7/inspections?pageNumber=0&pageSize=10&includeBeforeInstall=true&sortBy=REVIEWED_BY&sortDirection=DESC',
      }),
    );
  });

  it('adds a monitoring item to a structure', async () => {
    const { service, request } = withMockedRequest();
    const body = { frequencyCode: 'INS', frequencyComment: '', description: 'Scour.' };

    await service.createStructureMonitor('7', body);

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        url: '/api/v1/structures/7/monitors',
        data: body,
      }),
    );
  });

  it('saves an edit to one monitoring item', async () => {
    const { service, request } = withMockedRequest();
    const body = {
      statusCode: 'REQ',
      frequencyCode: 'ANN',
      frequencyComment: '',
      description: 'Scour.',
    };

    await service.updateStructureMonitor('7', '12', body);

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'PUT',
        url: '/api/v1/structures/7/monitors/12',
        data: body,
      }),
    );
  });

  it('deletes one repair of a structure', async () => {
    const { service, request } = withMockedRequest();

    await service.deleteStructureRepair('7', '12');

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'DELETE', url: '/api/v1/structures/7/repairs/12' }),
    );
  });

  it('deletes one monitoring item of a structure', async () => {
    const { service, request } = withMockedRequest();

    await service.deleteStructureMonitor('7', '12');

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'DELETE', url: '/api/v1/structures/7/monitors/12' }),
    );
  });
});
