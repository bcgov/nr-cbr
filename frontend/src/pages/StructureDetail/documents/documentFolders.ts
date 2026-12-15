import { STRUCTURE_FOLDER } from '../documentsResponse';

import type { DocumentFolder, StructureDocument } from '../documentsResponse';
import type { AttachmentTypeCodes, CodeOption } from '@/types/configuration';

import { formatShortDate } from '@/utils/date';

export { STRUCTURE_FOLDER };
export const STRUCTURE_FOLDER_TITLE = 'Structure documents and photos';

/** The type whose file must be described. */
export const OTHER = 'OTH';

/** The id each tile carries, so focus can be sent back to it. */
export const tileId = (document: StructureDocument) => `document-tile-${document.id}`;

/** The extensions shown as a photo: a browser can draw them. */
const IMAGES = new Set(['JPG', 'JPEG', 'PNG', 'GIF']);

export type FileKind = 'photo' | 'pdf' | 'zip' | 'other';

export const extensionOf = (document: StructureDocument): string =>
  (document.extension || document.filename?.split('.').pop() || '').toUpperCase();

/** What the file is, for its tile, its viewer actions and its list. */
export const kindOf = (document: StructureDocument): FileKind => {
  const extension = extensionOf(document);
  if (IMAGES.has(extension)) return 'photo';
  if (extension === 'PDF') return 'pdf';
  if (extension === 'ZIP') return 'zip';
  return 'other';
};

/** A PDF has a Document type; a photo or a ZIP a Photo view. */
export const listLabel = (document: StructureDocument) =>
  kindOf(document) === 'pdf' ? 'Document type' : 'Photo view';

/** The types a file may be given: a PDF's Document types, any other file's Photo views. */
export const typeOptions = (lists: AttachmentTypeCodes | undefined, pdf: boolean): CodeOption[] =>
  (pdf ? lists?.documentTypes : lists?.photoViews) ?? [];

export const isPhoto = (document: StructureDocument) => kindOf(document) === 'photo';

/** The type label beside "Created on": the extension, e.g. `JPG`. */
export const typeLabel = (document: StructureDocument) => extensionOf(document) || '—';

/**
 * What a file is called on its tile and in its viewer: its Photo View (or Document type), or its
 * file name when it has none.
 */
export const photoView = (document: StructureDocument): string =>
  document.attachmentType.description || document.attachmentType.code || document.filename || '';

/** A folder's row: the server's summary, named. Its files come a page at a time. */
export type Folder = DocumentFolder & { title: string };

export const inspectionFolderTitle = (date: string | null) =>
  `Inspection ${formatShortDate(date) || '(no date yet)'}`;

const named = (folder: DocumentFolder): Folder => ({
  ...folder,
  title:
    folder.key === STRUCTURE_FOLDER
      ? STRUCTURE_FOLDER_TITLE
      : inspectionFolderTitle(folder.inspectionDate),
});

const emptyFolder = (key: string, inspectionDate: string | null): DocumentFolder => ({
  key,
  inspectionId: key === STRUCTURE_FOLDER ? null : key,
  inspectionDate,
  photos: 0,
  documents: 0,
  lastAdded: null,
});

type FolderOptions = {
  /** On an inspection's page: that inspection, its folder first and always there. */
  current?: { id: string; date: string | null };
  /**
   * Folders that had files earlier in this visit and have none now — their last file deleted.
   * They stay, empty, rather than vanish from under the user; keyed to their inspection's date.
   */
  emptied?: ReadonlyMap<string, string | null>;
};

/**
 * The tab's folders from the server's: the current inspection's first (on its page), then every
 * other inspection's, newest first (undated ones, still being written, before them), and the
 * structure's own last. The structure's folder and the current inspection's are always there,
 * even empty, as are folders emptied here.
 */
export const buildFolders = (
  server: DocumentFolder[],
  { current, emptied }: FolderOptions = {},
): Folder[] => {
  const byKey = new Map(server.map((folder) => [folder.key, folder]));
  for (const [key, date] of emptied ?? []) {
    if (!byKey.has(key)) byKey.set(key, emptyFolder(key, date));
  }
  if (!byKey.has(STRUCTURE_FOLDER))
    byKey.set(STRUCTURE_FOLDER, emptyFolder(STRUCTURE_FOLDER, null));
  if (current) {
    // Its date from the page, so the folder's name follows the date as soon as it changes.
    const own = byKey.get(current.id) ?? emptyFolder(current.id, current.date);
    byKey.set(current.id, { ...own, inspectionDate: current.date });
  }

  const rank = (key: string) => {
    if (key === current?.id) return 0;
    if (key === STRUCTURE_FOLDER) return 2;
    return 1;
  };
  return [...byKey.values()].map(named).sort((a, b) => {
    const byRank = rank(a.key) - rank(b.key);
    if (byRank !== 0) return byRank;
    // Newest first, undated before any date; then the later inspection.
    if (a.inspectionDate !== b.inspectionDate) {
      if (a.inspectionDate === null) return -1;
      if (b.inspectionDate === null) return 1;
      return a.inspectionDate < b.inspectionDate ? 1 : -1;
    }
    return Number(b.key) - Number(a.key);
  });
};
