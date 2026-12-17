import {
  FileUploaderDropContainer,
  FileUploaderItem,
  InlineNotification,
  Select,
  SelectItem,
  TextArea,
} from '@carbon/react';
import { useEffect, useRef, useState } from 'react';

import FieldWithCounter from '@/components/core/FieldWithCounter';
import DetailSidePanel from '@/components/DetailSidePanel';

import { toBox, toIso } from '../dateBox';
import DateField from '../DateField';

import ConfirmModal from './ConfirmModal';
import { OTHER, typeOptions } from './documentFolders';
import { requiredFirst } from './requiredFirst';

import type { FC, RefObject } from 'react';

import { keepOpenPanel } from '@/components/DetailSidePanel/onePanel';
import { useDocumentExtensions, useFileAttachmentTypeCodes } from '@/hooks/useConfiguration';
import { useAddDocuments, type DocumentUploadOutcome } from '@/hooks/useStructureSearch';
import { apiErrorMessage, apiFieldErrors } from '@/utils/apiError';
import { byteLength, overLimitError } from '@/utils/textLimits';

/** Legacy's upload page: fifteen files, 10 MB a file. */
const MAX_FILES = 15;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** `FILENAME VARCHAR2(255 BYTE)`. */
const NAME_MAX = 255;
/** The description column, in bytes. */
const TEXT_MAX = 2000;
/**
 * What may be added: the server's list (the `ATTACHMENT_ALLOWED_TYPES` variable), upper case, so a
 * file it would refuse is caught as it is chosen, in the panel's own words, rather than after Save
 * in the server's. Until the list is in, nothing is checked here and the server has the say.
 */
const allowedExtensions = (server: string[] | undefined): ReadonlySet<string> | undefined =>
  server && server.length > 0
    ? new Set(server.map((extension) => extension.toUpperCase()))
    : undefined;

/** "JPG, PDF or ZIP". */
const formatList = (allowed: ReadonlySet<string>): string => {
  const list = [...allowed];
  return list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} or ${list.at(-1)}`;
};

type Props = {
  structureId: string;
  /** From an inspection's page: the files are the inspection's. */
  inspectionId?: string;
  /** Where the files go, for the subtitle: "To Inspection Jun 1, 2023" / "To Structure 62-001". */
  destination: string;
  /** What opened the panel, focused again on close. */
  launcherRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Every file was added: the panel closes and the tab says how many. */
  onAdded: (count: number) => void;
};

type Row = {
  key: number;
  file: File;
  /** What is wrong with the file itself, found as it was chosen: it gets no fields. */
  fileError?: string;
  attachmentTypeCode: string;
  /** `yyyy/mm/dd` as the box holds it. */
  createdDate: string;
  description: string;
};

type Field = 'attachmentTypeCode' | 'createdDate' | 'description';
type RowErrors = Partial<Record<Field | 'file', string>>;

const extensionOf = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot < 0 || dot === name.length - 1 ? '' : name.slice(dot + 1).toUpperCase();
};

const isPdf = (row: Row) => extensionOf(row.file.name) === 'PDF';
/** A PDF has a Document type; a photo or a ZIP a Photo view. */
const listLabel = (row: Row) => (isPdf(row) ? 'Document type' : 'Photo view');

const todayIso = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** One sentence: what's wrong and how to fix it. The item already names the file. */
const fileError = (file: File, allowed: ReadonlySet<string> | undefined): string | undefined => {
  if (allowed && !allowed.has(extensionOf(file.name))) {
    return `Format not supported. Remove it and choose a ${formatList(allowed)} file.`;
  }
  if (file.size === 0) return 'File is empty. Remove it and choose a file with content.';
  if (file.size > MAX_FILE_BYTES) {
    return 'File is larger than 10 MB. Remove it and choose a smaller file.';
  }
  if (byteLength(file.name) > NAME_MAX) {
    return 'File name is too long. Rename it to 255 characters or fewer, then choose it again.';
  }
  return undefined;
};

/** The form's own rules for one file's fields. */
const rowErrors = (row: Row): RowErrors => {
  const list = listLabel(row).toLowerCase();
  const errors: RowErrors = {};
  if (!row.attachmentTypeCode) errors.attachmentTypeCode = `Choose a ${list}.`;
  const iso = toIso(row.createdDate);
  if (!/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(row.createdDate.trim())) {
    errors.createdDate = 'Enter a date as yyyy/mm/dd.';
  } else if (iso === null) {
    errors.createdDate = 'Enter a valid date.';
  } else if (iso > todayIso()) {
    errors.createdDate = "The date can't be in the future.";
  }
  if (row.attachmentTypeCode === OTHER && !row.description.trim()) {
    errors.description = `Description is required when the ${list} is Other.`;
  } else if (overLimitError(row.description, TEXT_MAX)) {
    errors.description = overLimitError(row.description, TEXT_MAX);
  }
  return errors;
};

const FIELD_IDS: Record<Field, (key: number) => string> = {
  attachmentTypeCode: (key) => `add-file-type-${key}`,
  createdDate: (key) => `add-file-created-${key}`,
  description: (key) => `add-file-description-${key}`,
};

/**
 * Add files: a 480px side panel like the viewer. Choose or drop up to fifteen files of the types
 * the server accepts, 10 MB each; each becomes a group named by its file, with its Photo view (a
 * PDF's Document type), a description — required for Other — and the day it was created, today
 * unless changed.
 *
 * <p>A file with a problem of its own — empty, too big, the wrong format, too long a name — stays
 * in the list with its reason and no fields, for the user to remove; the others are not affected.
 *
 * <p>Save files sends the files one at a time (see `useAddDocuments`), so some can be added and
 * others not. Those added leave the list; the rest stay with their reason.
 */
const AddFilesPanel: FC<Props> = ({
  structureId,
  inspectionId,
  destination,
  launcherRef,
  onClose,
  onAdded,
}) => {
  const types = useFileAttachmentTypeCodes();
  const extensions = useDocumentExtensions();
  const allowed = allowedExtensions(extensions.data);
  const add = useAddDocuments(structureId, inspectionId);

  const [rows, setRows] = useState<Row[]>([]);
  const nextKey = useRef(0);
  /** Fields left so far, as `key.field` — each one's error shows from then on. */
  const [left, setLeft] = useState<ReadonlySet<string>>(() => new Set());
  const [submitted, setSubmitted] = useState(false);
  /** What the server refused, by row key, cleared field by field as each changes. */
  const [serverErrors, setServerErrors] = useState<Record<number, RowErrors>>({});
  const [noFiles, setNoFiles] = useState(false);
  /** Files beyond the fifteen, dropped as they were chosen. */
  const [overflow, setOverflow] = useState(0);
  /** "1 of 2 files were added…" at the top of the panel. */
  const [batchError, setBatchError] = useState<string>();
  /** What a screen reader hears as a file with a problem is added. */
  const [announcement, setAnnouncement] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const itemsRef = useRef<HTMLDivElement>(null);

  // Carbon names each remove button "Remove - name"; the design reads "Remove name".
  useEffect(() => {
    itemsRef.current
      ?.querySelectorAll<HTMLButtonElement>('[data-file-name] .cds--file-close')
      .forEach((button) => {
        const name = button.closest<HTMLElement>('[data-file-name]')?.dataset.fileName;
        if (name) button.setAttribute('aria-label', `Remove ${name}`);
      });
  });

  const shownFor = (row: Row): RowErrors => {
    const own = Object.entries(rowErrors(row)).filter(
      ([field]) => submitted || left.has(`${row.key}.${field}`),
    );
    return { ...serverErrors[row.key], ...Object.fromEntries(own) };
  };

  const addFiles = (files: File[]) => {
    const room = Math.max(0, MAX_FILES - rows.length);
    const taken = files.slice(0, room);
    setOverflow(files.length - taken.length);
    const added = taken.map((file) => ({
      key: nextKey.current++,
      file,
      fileError: fileError(file, allowed),
      // Both lists start empty: the user chooses, a PDF too.
      attachmentTypeCode: '',
      createdDate: toBox(todayIso()),
      description: '',
    }));
    setRows((current) => [...current, ...added]);
    setNoFiles(false);
    setAnnouncement(
      added
        .filter((row) => row.fileError)
        .map((row) => `${row.file.name} can't be added. ${row.fileError}`)
        .join(' '),
    );
  };

  const change = (key: number, field: Field, value: string) => {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
    setServerErrors((current) => ({ ...current, [key]: { ...current[key], [field]: undefined } }));
  };

  const removeRow = (key: number) => {
    setRows((current) => current.filter((row) => row.key !== key));
    setOverflow(0);
    setAnnouncement('');
  };

  const requestClose = () => {
    if (rows.length > 0 && !add.isPending) setConfirmDiscard(true);
    else onClose();
  };

  const settle = ({ added, failed }: DocumentUploadOutcome) => {
    if (failed.length === 0) {
      onAdded(added.length);
      return;
    }
    setRows((current) => current.filter((row) => !added.includes(row.key)));
    setServerErrors(
      Object.fromEntries(
        failed.map(({ key, error }) => {
          const fields = apiFieldErrors(error) as RowErrors;
          return [
            key,
            Object.keys(fields).length > 0
              ? fields
              : {
                  file: apiErrorMessage(error, 'Try again, or contact support if this continues.'),
                },
          ];
        }),
      ),
    );
    setBatchError(
      added.length === 0
        ? 'No files were added. Correct the files below and add them again.'
        : `${added.length} of ${added.length + failed.length} files were added. ` +
            'Correct the files below and add them again.',
    );
  };

  const save = () => {
    setSubmitted(true);
    setBatchError(undefined);
    if (rows.length === 0) {
      setNoFiles(true);
      requestAnimationFrame(() =>
        itemsRef.current
          ?.closest('.c4p--side-panel')
          ?.querySelector<HTMLElement>('.cds--file-browse-btn')
          ?.focus(),
      );
      return;
    }
    // A file with a problem of its own: nothing is sent, and its remove button takes focus.
    const broken = rows.find((row) => row.fileError);
    if (broken) {
      requestAnimationFrame(() =>
        itemsRef.current
          ?.querySelector<HTMLButtonElement>(`[data-row-key="${broken.key}"] .cds--file-close`)
          ?.focus(),
      );
      return;
    }
    for (const row of rows) {
      const errors = rowErrors(row);
      const field = (['attachmentTypeCode', 'description', 'createdDate'] as const).find(
        (each) => errors[each],
      );
      if (field) {
        requestAnimationFrame(() =>
          window.document.getElementById(FIELD_IDS[field](row.key))?.focus(),
        );
        return;
      }
    }
    setServerErrors({});
    add.mutate(
      {
        uploads: rows.map((row) => ({
          key: row.key,
          file: row.file,
          details: {
            attachmentTypeCode: row.attachmentTypeCode,
            createdDate: toIso(row.createdDate) as string,
            description: row.description,
          },
        })),
        onProgress: () => undefined,
      },
      { onSuccess: settle },
    );
  };

  return (
    <>
      <DetailSidePanel
        open
        title="Add files"
        subtitle={destination}
        size="md"
        className="documents-add"
        launcherRef={launcherRef}
        // From the empty state, the button that opened the panel has gone: the table's takes focus.
        fallbackFocusSelector={[
          '[data-testid="structure-documents-add"]',
          '[data-documents-focus-fallback]',
        ]}
        busy={add.isPending}
        onClose={requestClose}
        testId="add-files-panel"
        actions={[
          { label: 'Cancel', kind: 'tertiary', onClick: requestClose },
          {
            label: add.isPending ? 'Adding files…' : 'Save files',
            kind: 'primary',
            loading: add.isPending,
            onClick: () => {
              if (!add.isPending) save();
            },
          },
        ]}
      >
        <div className="documents-add__body" ref={itemsRef}>
          {batchError && (
            <InlineNotification
              kind="error"
              lowContrast
              hideCloseButton
              title={batchError}
              data-testid="add-files-batch-error"
            />
          )}

          <p className="documents-add__legend">{requiredFirst('Required fields', true)}</p>

          <div className="documents-add__drop">
            <p className="documents-add__label">{requiredFirst('Files', true)}</p>
            <p className="documents-add__helper" id="add-files-helper">
              Up to {MAX_FILES} files at a time, 10 MB each.
              {allowed && ` Accepted formats: ${[...allowed].join(', ')}.`}
            </p>
            <FileUploaderDropContainer
              labelText="Drag and drop one or more files here or click to upload"
              multiple
              accept={allowed && [...allowed].map((extension) => `.${extension.toLowerCase()}`)}
              disabled={add.isPending}
              aria-describedby="add-files-helper"
              data-testid="add-files-drop"
              onAddFiles={(_, { addedFiles }) => addFiles(addedFiles)}
            />
            {noFiles && (
              <p className="documents-add__error" data-testid="add-files-none">
                Choose at least one file.
              </p>
            )}
            {overflow > 0 && (
              <output className="documents-add__warning" data-testid="add-files-overflow">
                You can add up to {MAX_FILES} files at a time. {overflow}{' '}
                {overflow === 1 ? "file wasn't" : "files weren't"} added.
              </output>
            )}
            <output className="cds--visually-hidden">{announcement}</output>
          </div>

          {rows.map((row) => {
            const shown = shownFor(row);
            const label = listLabel(row);
            const fileProblem = row.fileError ?? shown.file;
            return (
              <fieldset
                key={row.key}
                className={
                  row.fileError
                    ? 'documents-add__file documents-add__file--error'
                    : 'documents-add__file'
                }
                data-row-key={row.key}
                data-testid={`add-file-${row.key}`}
              >
                <legend className="cds--visually-hidden">{row.file.name}</legend>
                <div data-file-name={row.file.name}>
                  <FileUploaderItem
                    name={row.file.name}
                    status={add.isPending && !row.fileError ? 'uploading' : 'edit'}
                    iconDescription={add.isPending ? 'Uploading' : 'Remove'}
                    invalid={Boolean(fileProblem)}
                    errorSubject={fileProblem}
                    size="md"
                    onDelete={() => removeRow(row.key)}
                  />
                </div>
                {!row.fileError && (
                  <>
                    <Select
                      id={FIELD_IDS.attachmentTypeCode(row.key)}
                      labelText={requiredFirst(label, true)}
                      value={row.attachmentTypeCode}
                      disabled={types.isLoading || add.isPending}
                      invalid={Boolean(shown.attachmentTypeCode)}
                      invalidText={shown.attachmentTypeCode}
                      onChange={(event) =>
                        change(row.key, 'attachmentTypeCode', event.target.value)
                      }
                      onBlur={() => setLeft(new Set(left).add(`${row.key}.attachmentTypeCode`))}
                    >
                      <SelectItem value="" text="Choose an option" />
                      {typeOptions(types.data, isPdf(row)).map((option) => (
                        <SelectItem
                          key={option.code}
                          value={option.code}
                          text={option.description}
                        />
                      ))}
                    </Select>
                    <FieldWithCounter used={byteLength(row.description)} limit={TEXT_MAX}>
                      <TextArea
                        id={FIELD_IDS.description(row.key)}
                        labelText={requiredFirst('Description', row.attachmentTypeCode === OTHER)}
                        rows={3}
                        value={row.description}
                        disabled={add.isPending}
                        invalid={Boolean(shown.description)}
                        invalidText={shown.description}
                        onChange={(event) => change(row.key, 'description', event.target.value)}
                        onBlur={() => setLeft(new Set(left).add(`${row.key}.description`))}
                      />
                    </FieldWithCounter>
                    <div className="documents-add__date">
                      <DateField
                        id={FIELD_IDS.createdDate(row.key)}
                        labelText={requiredFirst('Created on', true)}
                        helperText="yyyy/mm/dd"
                        maxDate={todayIso()}
                        value={row.createdDate}
                        disabled={add.isPending}
                        invalidText={shown.createdDate}
                        onChange={(value) => change(row.key, 'createdDate', value)}
                        onBlur={() => setLeft(new Set(left).add(`${row.key}.createdDate`))}
                      />
                    </div>
                  </>
                )}
              </fieldset>
            );
          })}
        </div>
      </DetailSidePanel>

      <ConfirmModal
        open={confirmDiscard}
        heading="Discard files?"
        confirmText="Discard"
        cancelText="Keep editing"
        onConfirm={() => {
          setConfirmDiscard(false);
          onClose();
        }}
        onCancel={() => {
          setConfirmDiscard(false);
          // The panel stays: one waiting to open in its place does not.
          keepOpenPanel();
        }}
        message="The files you chose and their details will not be added."
      />
    </>
  );
};

export default AddFilesPanel;
