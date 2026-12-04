import type { CodeValue } from './structureResponse';

/** One document's details; its bytes come from the file endpoint. */
export type StructureDocument = {
  id: string;
  /** The inspection it was attached to, or null for the structure's own. */
  inspectionId: string | null;
  inspectionDate: string | null;
  /** What the file shows or is — the link text. */
  attachmentType: CodeValue;
  /** When the photo was taken or the document made. */
  created: string | null;
  /** `EFILE_EXTENSION_CODE`, e.g. `JPG`. */
  extension: string | null;
  description: string | null;
  filename: string | null;
  /** An inspection's audit record — its report PDF as saved — never edited or deleted. */
  auditRecord: boolean;
  /** The day the file was added (`ENTRY_TIMESTAMP`), for a folder's "Last added". */
  added: string | null;
};

/**
 * One folder's files, all of them — `GET /v1/structures/{structureId}/documents/folders/{folder}/files`,
 * the backend's `StructureDocumentsResponse`: photos first, then the rest, each in the order added.
 */
export type FolderFilesResponse = { documents: StructureDocument[] };

/** The structure's own folder's key; an inspection's is its id. */
export const STRUCTURE_FOLDER = 'structure';

/**
 * One folder's summary — the backend's `DocumentFoldersResponse.Folder`. Its files come a page at
 * a time.
 */
export type DocumentFolder = {
  /** `structure`, or the inspection's id. */
  key: string;
  inspectionId: string | null;
  inspectionDate: string | null;
  photos: number;
  documents: number;
  lastAdded: string | null;
};

/**
 * The tab's folders — `GET /v1/structures/{structureId}/documents/folders`: each inspection's with
 * files to show, newest first, then the structure's own.
 */
export type DocumentFoldersResponse = {
  folders: DocumentFolder[];
  /** Files from before the superstructure was installed, left out unless asked for. */
  hiddenCount: number;
};

/** One file's details in an upload — the backend's `DocumentDetailsRequest`. */
export type DocumentDetailsRequest = {
  /** "Photo View" — `FILE_ATTACHMENT_TYPE_CODE`. */
  attachmentTypeCode: string;
  /** `yyyy-MM-dd`. */
  createdDate: string;
  description: string;
};

/** An edit to a document's details — the backend's `DocumentUpdateRequest`. */
export type DocumentUpdateRequest = { attachmentTypeCode: string; description: string };
