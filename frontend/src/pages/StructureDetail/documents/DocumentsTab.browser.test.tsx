import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import DocumentsTab from '../DocumentsTab';

import type { StructureDocument } from '../documentsResponse';
import type { ComponentProps } from 'react';

const authorization = vi.hoisted(() => ({ canEdit: false, canDelete: false }));
vi.mock('@/hooks/useAuthorization', () => ({ useAuthorization: () => authorization }));

const api = vi.hoisted(() => ({
  getDocumentFolders: vi.fn(),
  getDocumentFolderFiles: vi.fn(),
  getDocumentFile: vi.fn(),
  getDocumentThumbnail: vi.fn(),
  addDocument: vi.fn(),
  updateDocument: vi.fn(),
  deleteDocument: vi.fn(),
}));
const inspectionApi = vi.hoisted(() => ({
  addInspectionDocument: vi.fn(),
  deleteInspectionDocument: vi.fn(),
}));
const configurationApi = vi.hoisted(() => ({
  getFileAttachmentTypeCodes: vi.fn(),
  getDocumentExtensions: vi.fn(),
}));
vi.mock('@/services/APIs', () => ({
  default: {
    structureSearch: api,
    inspectionSearch: inspectionApi,
    configuration: configurationApi,
  },
}));

const doc = (id: string, overrides: Partial<StructureDocument> = {}): StructureDocument => ({
  id,
  inspectionId: null,
  inspectionDate: null,
  attachmentType: { code: 'DECK', description: 'Deck' },
  created: '2020-05-01',
  extension: 'JPG',
  description: null,
  filename: `${id}.jpg`,
  auditRecord: false,
  added: '2020-05-02',
  ...overrides,
});

const pdf = (id: string, overrides: Partial<StructureDocument> = {}) =>
  doc(id, {
    extension: 'PDF',
    filename: `${id}.pdf`,
    attachmentType: { code: 'RD', description: 'Record Drawing' },
    ...overrides,
  });

/**
 * The server, faked: the structure's files and the year its superstructure went in, answered as
 * the backend's folders and files are — the superstructure filter, photos first.
 */
const server = { documents: [] as StructureDocument[], yearBuilt: null as number | null };

const early = (document: StructureDocument) =>
  server.yearBuilt !== null &&
  document.created !== null &&
  document.created < `${server.yearBuilt}-01-01`;
const isPhotoFile = (document: StructureDocument) =>
  ['JPG', 'JPEG', 'PNG', 'GIF'].includes((document.extension ?? '').toUpperCase());
const folderOf = (document: StructureDocument) => document.inspectionId ?? 'structure';
const shownFiles = (include: boolean) =>
  include ? server.documents : server.documents.filter((document) => !early(document));

const fakeServer = () => {
  api.getDocumentFolders.mockImplementation(async (_: string, include: boolean) => {
    const shown = shownFiles(include);
    const keys = [...new Set(shown.map(folderOf))];
    const folders = keys
      .map((key) => {
        const files = shown.filter((document) => folderOf(document) === key);
        const photos = files.filter(isPhotoFile).length;
        return {
          key,
          inspectionId: key === 'structure' ? null : key,
          inspectionDate: files[0].inspectionDate,
          photos,
          documents: files.length - photos,
          lastAdded: files.reduce<string | null>(
            (latest, file) =>
              file.added && (!latest || file.added > latest) ? file.added : latest,
            null,
          ),
        };
      })
      .sort((a, b) =>
        a.key === 'structure'
          ? 1
          : b.key === 'structure'
            ? -1
            : (b.inspectionDate ?? '9').localeCompare(a.inspectionDate ?? '9'),
      );
    return { folders, hiddenCount: server.documents.filter(early).length };
  });
  api.getDocumentFolderFiles.mockImplementation(
    async (_: string, folder: string, include: boolean) => ({
      documents: shownFiles(include)
        .filter((document) => folderOf(document) === folder)
        .sort(
          (a, b) =>
            Number(!isPhotoFile(a)) - Number(!isPhotoFile(b)) || Number(a.id) - Number(b.id),
        ),
    }),
  );
};

const showing = (
  documents: StructureDocument[],
  props: Partial<ComponentProps<typeof DocumentsTab>> = {},
  yearBuilt: number | null = null,
) => {
  server.documents = documents;
  server.yearBuilt = yearBuilt;
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <DocumentsTab structureId="7" structureName="62-001" opened {...props} />
    </QueryClientProvider>,
  );
};

/** The folder rows' keys, top to bottom. */
const folderOrder = () =>
  Array.from(document.querySelectorAll('tr[data-testid^="documents-folder-"]')).map((row) =>
    row.getAttribute('data-testid')!.slice('documents-folder-'.length),
  );

const cellsOf = (key: string) =>
  within(screen.getByTestId(`documents-folder-${key}`))
    .getAllByRole('cell')
    .map((cell) => cell.textContent?.trim());

const expandFolder = async (title: string) =>
  userEvent.click(await screen.findByRole('button', { name: `Expand ${title}` }));

const viewer = () => screen.getByTestId('document-viewer');

const fileOf = (name: string, bytes = 10) =>
  new File([new Uint8Array(bytes)], name, { type: 'application/octet-stream' });

beforeEach(() => {
  authorization.canEdit = false;
  authorization.canDelete = false;
  for (const mock of [...Object.values(api), ...Object.values(inspectionApi)]) mock.mockReset();
  fakeServer();
  api.getDocumentFile.mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' }));
  api.getDocumentThumbnail.mockResolvedValue(new Blob(['t'], { type: 'image/jpeg' }));
  api.addDocument.mockResolvedValue({ id: '91' });
  api.updateDocument.mockResolvedValue(undefined);
  api.deleteDocument.mockResolvedValue(undefined);
  configurationApi.getFileAttachmentTypeCodes.mockResolvedValue({
    photoViews: [
      { code: 'DECK', description: 'Deck' },
      { code: 'PIER', description: 'Pier' },
    ],
    documentTypes: [
      { code: 'REC', description: 'Record Drawing' },
      { code: 'PHOTO', description: 'Photos' },
      { code: 'OTH', description: 'Other' },
    ],
  });
  configurationApi.getDocumentExtensions.mockResolvedValue(['JPEG', 'JPG', 'PDF', 'ZIP']);
});

describe('DocumentsTab — folders', () => {
  it('lists each inspection newest first and the structure last, with counts, all closed', async () => {
    showing([
      doc('1'),
      pdf('2'),
      doc('3', { inspectionId: '20', inspectionDate: '2021-06-01', added: '2021-06-03' }),
      doc('4', { inspectionId: '30', inspectionDate: '2023-06-01', added: '2023-06-02' }),
      doc('5', { inspectionId: '30', inspectionDate: '2023-06-01', added: '2023-07-09' }),
    ]);

    await screen.findByTestId('documents-folder-structure');
    expect(folderOrder()).toEqual(['30', '20', 'structure']);
    expect(cellsOf('30').slice(1)).toEqual(['Inspection 2023/06/01', '2', '0', '2023/07/09']);
    expect(cellsOf('structure').slice(1)).toEqual([
      'Structure documents and photos',
      '1',
      '1',
      '2020/05/02',
    ]);
    expect(screen.queryByTestId('documents-grid-30')).not.toBeInTheDocument();
  });

  it('puts the current inspection first, open, and keeps its folder when it has no files', async () => {
    showing([doc('1'), doc('3', { inspectionId: '20', inspectionDate: '2021-06-01' })], {
      inspection: { id: '41', date: '2024-05-01' },
    });

    await screen.findByTestId('documents-folder-41');
    expect(folderOrder()).toEqual(['41', '20', 'structure']);
    // No files: no expand button, the counts zero and Last added a dash.
    expect(cellsOf('41')).toEqual(['', 'Inspection 2024/05/01', '0', '0', '—No value']);
    expect(
      within(screen.getByTestId('documents-folder-41')).queryByRole('button'),
    ).not.toBeInTheDocument();
  });

  it('opens a folder onto its tiles: photos first, then documents, each in the order added', async () => {
    showing([pdf('5'), doc('9', { description: 'North side' }), doc('2'), pdf('3')]);

    await expandFolder('Structure documents and photos');

    const tiles = within(screen.getByTestId('documents-grid-structure')).getAllByRole('button');
    expect(tiles.map((tile) => tile.id)).toEqual([
      'document-tile-2',
      'document-tile-9',
      'document-tile-3',
      'document-tile-5',
    ]);
    expect(tiles[0]).toHaveAccessibleName('Deck, 2020/05/01');
    expect(tiles[1]).toMatchTextContent(/Deck · North side/);
    // A photo's tile draws its server-made thumbnail, never the whole photo; a PDF fetches nothing.
    await vi.waitFor(() => expect(api.getDocumentThumbnail).toHaveBeenCalledWith('7', '2'));
    expect(api.getDocumentThumbnail).not.toHaveBeenCalledWith('7', '3');
    expect(api.getDocumentFile).not.toHaveBeenCalled();
  });

  it('shows every tile of the folder at once, no pages, each picture loading as it comes into view', async () => {
    showing(Array.from({ length: 45 }, (_, index) => doc(String(index + 1))));

    await expandFolder('Structure documents and photos');

    const tiles = () =>
      screen.getByTestId('documents-grid-structure').querySelectorAll('[id^="document-tile-"]');
    await vi.waitFor(() => expect(tiles()).toHaveLength(45));
    expect(api.getDocumentFolderFiles).toHaveBeenCalledWith('7', 'structure', false);
    expect(screen.queryByRole('button', { name: 'Next page' })).not.toBeInTheDocument();
    // Every tile names its file from the start; the picture is fetched only once the tile is near.
    expect(screen.getByTestId('document-tile-45')).toHaveAccessibleName('Deck, 2020/05/01');
  });

  it('shows the image icon when a photo will not load', async () => {
    api.getDocumentThumbnail.mockRejectedValue(new Error('boom'));
    showing([doc('1')]);

    await expandFolder('Structure documents and photos');

    expect(await screen.findByTestId('document-tile-image-failed')).toBeInTheDocument();
  });

  it('shows every audit record, with no filter to ask for the earlier ones', async () => {
    const audit = (id: string) =>
      pdf(id, {
        inspectionId: '30',
        inspectionDate: '2023-06-01',
        attachmentType: { code: 'OTH', description: 'Other' },
        auditRecord: true,
      });
    showing([audit('11'), audit('13'), audit('12')]);

    await screen.findByTestId('documents-folder-30');
    expect(cellsOf('30')[3]).toBe('3');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('says so when the list cannot be loaded', async () => {
    api.getDocumentFolders.mockRejectedValue(new Error('boom'));
    showing([]);

    expect(await screen.findByTestId('structure-documents-error')).toMatchTextContent(
      'Documents and photos could not be loaded',
    );
  });
});

describe('DocumentsTab — files from before the superstructure', () => {
  it('hides them behind a toggle that counts them', async () => {
    showing(
      [
        doc('1', { created: '2010-01-01' }),
        doc('2', { created: '2016-01-01' }),
        doc('3', { inspectionId: '20', inspectionDate: '2010-06-01', created: '2010-06-01' }),
      ],
      {},
      2015,
    );

    await screen.findByTestId('documents-folder-structure');
    expect(folderOrder()).toEqual(['structure']);
    const toggle = screen.getByRole('switch', {
      name: 'Show files from before the current superstructure (2)',
    });

    await userEvent.click(toggle);

    expect(folderOrder()).toEqual(['20', 'structure']);
    expect(cellsOf('structure')[2]).toBe('2');
  });

  it('has no toggle when there is nothing hidden', async () => {
    showing([doc('1')], {}, 2015);

    await screen.findByTestId('documents-folder-structure');
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('shows "No current files" when all are hidden; Show hidden files brings them back', async () => {
    authorization.canDelete = true;
    showing([doc('1', { created: '2010-01-01' })], {}, 2015);

    const empty = await screen.findByTestId('structure-documents-empty');
    expect(empty).toMatchTextContent(
      /No current files.*1 file from before the superstructure was installed is hidden\./,
    );
    expect(within(empty).getByRole('button', { name: 'Add files' })).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();

    await userEvent.click(within(empty).getByRole('button', { name: 'Show hidden files' }));

    const toggle = await screen.findByRole('switch');
    expect(toggle).toBeChecked();
    await vi.waitFor(() => expect(toggle).toHaveFocus());

    await userEvent.click(toggle);

    expect(await screen.findByTestId('structure-documents-empty')).toBeInTheDocument();
  });

  it('shows "No files yet" with Add files only for a user who may add', async () => {
    showing([]);

    const empty = await screen.findByTestId('structure-documents-empty');
    expect(empty).toMatchTextContent(
      /No files yet.*Photos and documents added to this structure show here\./,
    );
    expect(within(empty).queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('DocumentsTab — viewer', () => {
  const openViewer = async (documents: StructureDocument[], tile = '1') => {
    showing(documents);
    await expandFolder('Structure documents and photos');
    await userEvent.click(screen.getByTestId(`document-tile-${tile}`));
    return viewer();
  };

  it('opens from a tile, titled by its folder, counting and moving within it', async () => {
    const panel = await openViewer([doc('1'), doc('2'), pdf('3')]);

    expect(within(panel).getByRole('complementary')).toHaveAccessibleName(
      'Structure documents and photos',
    );
    expect(within(panel).getByTestId('document-viewer-count')).toHaveTextContent('1 of 3');
    expect(within(panel).getByTestId('document-viewer-previous')).toBeDisabled();
    expect(screen.getByTestId('document-tile-1')).toHaveAttribute('aria-current', 'true');

    await userEvent.click(within(panel).getByTestId('document-viewer-next'));
    expect(within(panel).getByTestId('document-viewer-count')).toHaveTextContent('2 of 3');

    // ←/→ move too, from anywhere in the panel but a field.
    await userEvent.keyboard('{ArrowRight}');
    expect(within(panel).getByTestId('document-viewer-count')).toHaveTextContent('3 of 3');
    expect(within(panel).getByTestId('document-viewer-next')).toBeDisabled();
    // A PDF: its icon, no preview, Open rather than Open full size.
    expect(within(panel).getByTestId('document-viewer-no-preview')).toMatchTextContent(
      'No preview available',
    );
    expect(within(panel).getByTestId('document-viewer-open')).toHaveAccessibleName(
      'Open, opens in a new tab',
    );
  });

  it('goes back to the first file from the second', async () => {
    const panel = await openViewer([doc('1'), doc('2'), doc('3')], '2');

    expect(within(panel).getByTestId('document-viewer-count')).toHaveTextContent('2 of 3');
    expect(within(panel).getByTestId('document-viewer-previous')).toBeEnabled();

    await userEvent.click(within(panel).getByTestId('document-viewer-previous'));

    await vi.waitFor(() =>
      expect(within(viewer()).getByTestId('document-viewer-count')).toHaveTextContent('1 of 3'),
    );
    expect(within(viewer()).getByTestId('document-viewer-previous')).toBeDisabled();
  });

  it('moves through a long folder, the open file highlighted in the grid', async () => {
    showing(Array.from({ length: 25 }, (_, index) => doc(String(index + 1))));
    await expandFolder('Structure documents and photos');
    await userEvent.click(await screen.findByTestId('document-tile-20'));
    expect(within(viewer()).getByTestId('document-viewer-count')).toHaveTextContent('20 of 25');

    await userEvent.click(within(viewer()).getByTestId('document-viewer-next'));

    await vi.waitFor(() =>
      expect(within(viewer()).getByTestId('document-viewer-count')).toHaveTextContent('21 of 25'),
    );
    expect(await screen.findByTestId('document-tile-21')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('document-tile-20')).not.toHaveAttribute('aria-current');
  });

  it('shows the whole photo in the viewer, not its thumbnail', async () => {
    const panel = await openViewer([doc('1')]);

    await within(panel).findByTestId('document-viewer-image');
    expect(api.getDocumentFile).toHaveBeenCalledWith('7', '1');
  });

  it('gives the photo its view and description as alt text, the date and type under it', async () => {
    const panel = await openViewer([doc('1', { description: 'North side' })]);

    expect(await within(panel).findByTestId('document-viewer-image')).toHaveAttribute(
      'alt',
      'Deck, North side',
    );
    expect(within(panel).getByTestId('document-viewer-created')).toHaveTextContent('2020/05/01');
    expect(within(panel).getByTestId('document-viewer-type')).toHaveTextContent('JPG');
    expect(within(panel).getByTestId('document-viewer-open')).toHaveAccessibleName(
      'Open full size, opens in a new tab',
    );
  });

  it('offers a ZIP Download alone, no Open', async () => {
    const panel = await openViewer([doc('1', { extension: 'ZIP', filename: 'photos.zip' })]);

    expect(within(panel).queryByTestId('document-viewer-open')).not.toBeInTheDocument();
    expect(within(panel).getByTestId('document-viewer-download')).toBeInTheDocument();
  });

  it('closes on Esc and gives focus back to the tile that opened it', async () => {
    await openViewer([doc('1'), doc('2')]);
    await vi.waitFor(() => expect(viewer().contains(document.activeElement)).toBe(true));

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByTestId('document-viewer')).not.toBeInTheDocument();
    await vi.waitFor(() => expect(screen.getByTestId('document-tile-1')).toHaveFocus());
  });

  it('shows a read-only user the details as text, with no Delete and no Save', async () => {
    const panel = await openViewer([doc('1')]);

    expect(within(panel).getByTestId('document-viewer-view')).toHaveTextContent('Deck');
    expect(within(panel).getByTestId('document-viewer-description-text')).toHaveTextContent(
      '—No value',
    );
    expect(within(panel).queryByTestId('document-viewer-delete')).not.toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(within(panel).getByTestId('document-viewer-download')).toBeInTheDocument();
  });

  it("offers a photo the Photo views, keeping a type it has that they don't", async () => {
    authorization.canEdit = true;
    const panel = await openViewer([
      doc('1', { attachmentType: { code: 'PHOTO', description: 'Photos' } }),
    ]);
    const type = within(panel).getByTestId('document-viewer-type-select');
    await vi.waitFor(() => expect(type).toHaveValue('PHOTO'));

    const options = within(type)
      .getAllByRole('option')
      .map((option) => option.getAttribute('value'));
    expect(options).toEqual(['', 'PHOTO', 'DECK', 'PIER']);
  });

  it('saves the photo view and description, staying open with "Changes saved"', async () => {
    authorization.canEdit = true;
    const panel = await openViewer([doc('1'), doc('2')]);
    const type = within(panel).getByTestId('document-viewer-type-select');
    await vi.waitFor(() => expect(type).toHaveValue('DECK'));

    await userEvent.selectOptions(type, 'PIER');
    await userEvent.type(within(panel).getByTestId('document-viewer-description'), 'Spalling.');
    await userEvent.click(within(panel).getByRole('button', { name: 'Save changes' }));

    await vi.waitFor(() =>
      expect(api.updateDocument).toHaveBeenCalledWith('7', '1', {
        attachmentTypeCode: 'PIER',
        description: 'Spalling.',
      }),
    );
    expect(await within(panel).findByTestId('document-viewer-notice')).toMatchTextContent(
      'Changes saved',
    );
  });

  it('labels a PDF by its document type', async () => {
    authorization.canEdit = true;
    const panel = await openViewer([pdf('1')]);

    expect(within(panel).getByTestId('document-viewer-type-select')).toHaveAccessibleName(
      /Document type/,
    );
  });

  it('asks before leaving unsaved changes; Keep editing stays, Discard changes moves on', async () => {
    authorization.canEdit = true;
    const panel = await openViewer([doc('1'), doc('2')]);
    await userEvent.type(within(panel).getByTestId('document-viewer-description'), 'Rust.');

    await userEvent.click(within(panel).getByTestId('document-viewer-next'));
    const modal = await screen.findByRole('dialog', { name: 'Discard unsaved changes?' });
    await vi.waitFor(() =>
      expect(within(modal).getByRole('button', { name: 'Keep editing' })).toHaveFocus(),
    );
    await userEvent.click(within(modal).getByRole('button', { name: 'Keep editing' }));
    expect(within(panel).getByTestId('document-viewer-count')).toHaveTextContent('1 of 2');
    expect(within(panel).getByTestId('document-viewer-description')).toHaveValue('Rust.');

    await userEvent.click(within(panel).getByTestId('document-viewer-next'));
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: 'Discard unsaved changes?' })).getByRole(
        'button',
        { name: 'Discard changes' },
      ),
    );
    expect(within(viewer()).getByTestId('document-viewer-count')).toHaveTextContent('2 of 2');
  });

  it('deletes after asking, then shows the next file with "File deleted"', async () => {
    authorization.canDelete = true;
    const panel = await openViewer([doc('1'), doc('2')]);
    server.documents = [doc('2')];

    await userEvent.click(within(panel).getByTestId('document-viewer-delete'));
    const modal = await screen.findByRole('dialog', { name: 'Delete file?' });
    expect(modal).toMatchTextContent(
      '“Deck” (JPG, 2020/05/01) will be deleted. This action cannot be undone.',
    );
    await userEvent.click(within(modal).getByRole('button', { name: 'Delete' }));

    await vi.waitFor(() => expect(api.deleteDocument).toHaveBeenCalledWith('7', '1'));
    expect(await within(viewer()).findByTestId('document-viewer-notice')).toMatchTextContent(
      'File deleted',
    );
    expect(within(viewer()).getByTestId('document-viewer-count')).toHaveTextContent('1 of 1');
  });

  it("closes on deleting a folder's last file, says so on the tab, and keeps the row empty", async () => {
    authorization.canDelete = true;
    showing([doc('1', { inspectionId: '30', inspectionDate: '2023-06-01' }), doc('2')]);
    await expandFolder('Inspection 2023/06/01');
    await userEvent.click(screen.getByTestId('document-tile-1'));
    server.documents = [doc('2')];

    await userEvent.click(within(viewer()).getByTestId('document-viewer-delete'));
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: 'Delete file?' })).getByRole('button', {
        name: 'Delete',
      }),
    );

    expect(await screen.findByTestId('documents-notice')).toMatchTextContent('File deleted');
    expect(screen.queryByTestId('document-viewer')).not.toBeInTheDocument();
    expect(cellsOf('30')).toEqual(['', 'Inspection 2023/06/01', '0', '0', '—No value']);
  });

  it('never offers to edit or delete an audit record', async () => {
    authorization.canEdit = true;
    authorization.canDelete = true;
    const panel = await openViewer([
      pdf('1', { attachmentType: { code: 'OTH', description: 'Other' }, auditRecord: true }),
    ]);

    expect(within(panel).queryByTestId('document-viewer-delete')).not.toBeInTheDocument();
    expect(within(panel).queryByTestId('document-viewer-type-select')).not.toBeInTheDocument();
  });
});

describe('DocumentsTab — Add files', () => {
  const openAdd = async (
    files: File[],
    props: Partial<ComponentProps<typeof DocumentsTab>> = {},
  ) => {
    authorization.canDelete = true;
    authorization.canEdit = true;
    showing([doc('1')], props);
    await userEvent.click(await screen.findByRole('button', { name: 'Add files' }));
    const panel = await screen.findByTestId('add-files-panel');
    await vi.waitFor(() => expect(configurationApi.getFileAttachmentTypeCodes).toHaveBeenCalled());
    // The server's formats are in, so a file is checked as it is chosen.
    await vi.waitFor(() =>
      expect(panel.querySelector('input[type="file"]')).toHaveAttribute('accept'),
    );
    if (files.length > 0) {
      await userEvent.upload(panel.querySelector('input[type="file"]') as HTMLInputElement, files);
    }
    return panel;
  };

  const groups = (panel: HTMLElement) => within(panel).getAllByRole('group');

  it('is offered from Level 2 on the structure page, and says where the files go', async () => {
    const panel = await openAdd([]);

    expect(panel).toMatchTextContent('To Structure 62-001');
    // The formats are the server's list, as it sends them.
    await vi.waitFor(() =>
      expect(panel).toMatchTextContent(
        'Up to 15 files at a time, 10 MB each. Accepted formats: JPEG, JPG, PDF, ZIP.',
      ),
    );
    expect(panel.querySelector('input[type="file"]')).toHaveAttribute(
      'accept',
      '.jpeg,.jpg,.pdf,.zip',
    );
  });

  it('is not offered to a user who may not add', async () => {
    authorization.canEdit = true;
    showing([doc('1')]);

    await screen.findByTestId('documents-folder-structure');
    expect(screen.queryByRole('button', { name: 'Add files' })).not.toBeInTheDocument();
  });

  it('gives each file its own group, named by the file, the list empty to start — a PDF too', async () => {
    const panel = await openAdd([fileOf('deck.jpg'), fileOf('plan.pdf')]);

    const [deck, plan] = groups(panel);
    expect(deck).toHaveAccessibleName('deck.jpg');
    expect(within(deck).getByRole('combobox', { name: /Photo view/ })).toHaveValue('');
    expect(within(plan).getByRole('combobox', { name: /Document type/ })).toHaveValue('');
    const values = (group: HTMLElement) =>
      within(within(group).getByRole('combobox'))
        .getAllByRole('option')
        .map((option) => option.getAttribute('value'));
    expect(values(deck)).toEqual(['', 'DECK', 'PIER']);
    expect(values(plan)).toEqual(['', 'REC', 'PHOTO', 'OTH']);
    expect(within(deck).getByRole('button', { name: 'Remove deck.jpg' })).toBeInTheDocument();
  });

  it('checks the fields on Save files, focusing the first wrong one, and sends nothing', async () => {
    const panel = await openAdd([fileOf('plan.pdf')]);
    const [plan] = groups(panel);
    await userEvent.selectOptions(within(plan).getByRole('combobox'), 'OTH');

    await userEvent.click(within(panel).getByRole('button', { name: 'Save files' }));

    expect(plan).toMatchTextContent('Description is required when the document type is Other.');
    await vi.waitFor(() =>
      expect(within(plan).getByRole('textbox', { name: /Description/ })).toHaveFocus(),
    );
    expect(api.addDocument).not.toHaveBeenCalled();
  });

  it('asks for at least one file', async () => {
    const panel = await openAdd([]);

    await userEvent.click(within(panel).getByRole('button', { name: 'Save files' }));

    expect(within(panel).getByTestId('add-files-none')).toMatchTextContent(
      'Choose at least one file.',
    );
  });

  it('keeps a file with a problem in the list, without fields, and sends nothing while it is there', async () => {
    const panel = await openAdd([
      fileOf('notes.exe'),
      fileOf('big.jpg', 10 * 1024 * 1024 + 1),
      fileOf('empty.jpg', 0),
      fileOf('deck.jpg'),
    ]);

    const [exe, big, empty, deck] = groups(panel);
    expect(exe).toMatchTextContent(
      'Format not supported. Remove it and choose a JPEG, JPG, PDF or ZIP file.',
    );
    expect(big).toMatchTextContent(
      'File is larger than 10 MB. Remove it and choose a smaller file.',
    );
    expect(empty).toMatchTextContent('File is empty. Remove it and choose a file with content.');
    expect(within(exe).queryByRole('combobox')).not.toBeInTheDocument();
    expect(within(deck).getByRole('combobox')).toBeInTheDocument();
    expect(panel).toMatchTextContent(/notes\.exe can't be added\./);

    await userEvent.click(within(panel).getByRole('button', { name: 'Save files' }));

    await vi.waitFor(() =>
      expect(within(exe).getByRole('button', { name: 'Remove notes.exe' })).toHaveFocus(),
    );
    expect(api.addDocument).not.toHaveBeenCalled();
  });

  it("flags a format the server does not take as it is chosen, in the panel's words", async () => {
    // The server's list has no JPEG: a .jpeg is refused here, not after Save.
    configurationApi.getDocumentExtensions.mockResolvedValue(['JPG', 'PDF', 'ZIP']);
    const panel = await openAdd([]);
    await vi.waitFor(() =>
      expect(panel.querySelector('input[type="file"]')).toHaveAttribute('accept', '.jpg,.pdf,.zip'),
    );

    await userEvent.upload(panel.querySelector('input[type="file"]') as HTMLInputElement, [
      fileOf('deck.jpeg'),
    ]);

    const [deck] = groups(panel);
    expect(deck).toMatchTextContent(
      'Format not supported. Remove it and choose a JPG, PDF or ZIP file.',
    );
    expect(within(deck).queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('keeps the first 15 files and says how many were left out', async () => {
    const panel = await openAdd(Array.from({ length: 17 }, (_, index) => fileOf(`${index}.jpg`)));

    expect(groups(panel)).toHaveLength(15);
    expect(within(panel).getByTestId('add-files-overflow')).toMatchTextContent(
      "You can add up to 15 files at a time. 2 files weren't added.",
    );
  });

  it('adds the files, closes, says how many and opens the folder', async () => {
    const panel = await openAdd([fileOf('deck.jpg')]);
    const [deck] = groups(panel);
    await userEvent.selectOptions(within(deck).getByRole('combobox'), 'DECK');

    await userEvent.click(within(panel).getByRole('button', { name: 'Save files' }));

    await vi.waitFor(() =>
      expect(api.addDocument).toHaveBeenCalledWith('7', expect.any(File), {
        attachmentTypeCode: 'DECK',
        createdDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        description: '',
      }),
    );
    await vi.waitFor(() => expect(screen.queryByTestId('add-files-panel')).not.toBeInTheDocument());
    expect(screen.getByTestId('documents-notice')).toMatchTextContent('1 file added');
    expect(screen.getByTestId('documents-grid-structure')).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Add files' })).toHaveFocus());
  });

  it("adds an inspection's files to it, from its page", async () => {
    inspectionApi.addInspectionDocument.mockResolvedValue({ id: '92' });
    const panel = await openAdd([fileOf('deck.jpg')], {
      inspection: { id: '41', date: '2024-05-01' },
    });
    expect(panel).toMatchTextContent('To Inspection 2024/05/01');
    await userEvent.selectOptions(within(groups(panel)[0]).getByRole('combobox'), 'DECK');

    await userEvent.click(within(panel).getByRole('button', { name: 'Save files' }));

    await vi.waitFor(() =>
      expect(inspectionApi.addInspectionDocument).toHaveBeenCalledWith(
        '41',
        expect.any(File),
        expect.objectContaining({ attachmentTypeCode: 'DECK' }),
      ),
    );
  });

  it('keeps the files not added, with the reason, and says how many were', async () => {
    api.addDocument
      .mockResolvedValueOnce({ id: '91' })
      .mockRejectedValueOnce({ status: 413, body: { detail: 'The file is too large.' } });
    const panel = await openAdd([fileOf('a.jpg'), fileOf('b.jpg')]);
    for (const group of groups(panel)) {
      await userEvent.selectOptions(within(group).getByRole('combobox'), 'DECK');
    }

    await userEvent.click(within(panel).getByRole('button', { name: 'Save files' }));

    await vi.waitFor(() => expect(groups(panel)).toHaveLength(1));
    expect(groups(panel)[0]).toHaveAccessibleName('b.jpg');
    expect(groups(panel)[0]).toMatchTextContent('The file is too large.');
    expect(within(panel).getByTestId('add-files-batch-error')).toMatchTextContent(
      '1 of 2 files were added. Correct the files below and add them again.',
    );
  });

  it('says no files were added when none were', async () => {
    api.addDocument.mockRejectedValueOnce({ status: 500, body: { detail: 'Try again later.' } });
    const panel = await openAdd([fileOf('a.jpg')]);
    await userEvent.selectOptions(within(groups(panel)[0]).getByRole('combobox'), 'DECK');

    await userEvent.click(within(panel).getByRole('button', { name: 'Save files' }));

    expect(await within(panel).findByTestId('add-files-batch-error')).toMatchTextContent(
      'No files were added. Correct the files below and add them again.',
    );
  });

  it('asks before discarding chosen files', async () => {
    const panel = await openAdd([fileOf('deck.jpg')]);

    await userEvent.click(within(panel).getByRole('button', { name: 'Cancel' }));
    const modal = await screen.findByRole('dialog', { name: 'Discard files?' });
    await userEvent.click(within(modal).getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByTestId('add-files-panel')).toBeInTheDocument();

    await userEvent.click(within(panel).getByRole('button', { name: 'Cancel' }));
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: 'Discard files?' })).getByRole('button', {
        name: 'Discard',
      }),
    );
    expect(screen.queryByTestId('add-files-panel')).not.toBeInTheDocument();
  });

  it('closes from the X straight away with no files chosen', async () => {
    const panel = await openAdd([]);
    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    await vi.waitFor(() => expect(screen.queryByTestId('add-files-panel')).not.toBeInTheDocument());
  });

  it('asks before the X discards chosen files', async () => {
    const panel = await openAdd([fileOf('deck.jpg')]);
    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: 'Discard files?' })).getByRole('button', {
        name: 'Discard',
      }),
    );
    await vi.waitFor(() => expect(screen.queryByTestId('add-files-panel')).not.toBeInTheDocument());
  });
});
