import { describe, expect, it } from 'vitest';

import { buildFolders, kindOf, listLabel } from './documentFolders';

import type { DocumentFolder, StructureDocument } from '../documentsResponse';

const doc = (id: string, overrides: Partial<StructureDocument> = {}): StructureDocument => ({
  id,
  inspectionId: null,
  inspectionDate: null,
  attachmentType: { code: 'PHOTO', description: 'Deck' },
  created: '2020-05-01',
  extension: 'JPG',
  description: null,
  filename: `${id}.jpg`,
  auditRecord: false,
  added: null,
  ...overrides,
});

const folder = (key: string, inspectionDate: string | null): DocumentFolder => ({
  key,
  inspectionId: key === 'structure' ? null : key,
  inspectionDate,
  photos: 1,
  documents: 0,
  lastAdded: '2024-01-01',
});

describe('buildFolders', () => {
  it('puts an undated inspection — still being written — before the dated ones', () => {
    const folders = buildFolders([
      folder('20', '2021-06-01'),
      folder('50', null),
      folder('30', '2023-06-01'),
    ]);

    expect(folders.map((each) => each.key)).toEqual(['50', '30', '20', 'structure']);
    expect(folders[0].title).toBe('Inspection (no date yet)');
  });

  it('orders two inspections on the same day by the later one first', () => {
    const folders = buildFolders([folder('20', '2021-06-01'), folder('21', '2021-06-01')]);

    expect(folders.map((each) => each.key)).toEqual(['21', '20', 'structure']);
  });

  it('keeps the structure folder, and an emptied one, empty', () => {
    const folders = buildFolders([], { emptied: new Map([['30', '2023-06-01']]) });

    expect(folders[0]).toMatchObject({
      key: '30',
      title: 'Inspection 2023/06/01',
      photos: 0,
      documents: 0,
      lastAdded: null,
    });
    expect(folders[1]).toMatchObject({ key: 'structure', photos: 0, documents: 0 });
  });

  it('names the current inspection by the date the page has, first, even with no files', () => {
    const named = buildFolders([folder('41', '2024-05-01')], {
      current: { id: '41', date: '2024-05-08' },
    });
    const empty = buildFolders([folder('20', '2021-06-01')], {
      current: { id: '41', date: null },
    });

    expect(named[0].title).toBe('Inspection 2024/05/08');
    expect(empty.map((each) => each.key)).toEqual(['41', '20', 'structure']);
  });
});

describe('kindOf and listLabel', () => {
  it('reads the kind from the extension, or failing that the file name', () => {
    expect(kindOf(doc('1', { extension: 'jpeg' }))).toBe('photo');
    expect(kindOf(doc('1', { extension: null, filename: 'plan.PDF' }))).toBe('pdf');
    expect(kindOf(doc('1', { extension: 'ZIP' }))).toBe('zip');
    expect(kindOf(doc('1', { extension: 'DOCX' }))).toBe('other');
  });

  it('gives a PDF a Document type, and a photo or a ZIP a Photo view', () => {
    expect(listLabel(doc('1', { extension: 'PDF' }))).toBe('Document type');
    expect(listLabel(doc('1', { extension: 'ZIP' }))).toBe('Photo view');
    expect(listLabel(doc('1'))).toBe('Photo view');
  });
});
