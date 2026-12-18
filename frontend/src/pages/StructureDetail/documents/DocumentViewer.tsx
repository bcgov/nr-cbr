import {
  ChevronLeft,
  ChevronRight,
  Download,
  Image,
  Launch,
  Pdf,
  TrashCan,
  Zip,
  Document as DocumentIcon,
} from '@carbon/icons-react';
import {
  Button,
  InlineNotification,
  Select,
  SelectItem,
  SkeletonPlaceholder,
  SkeletonText,
  TextArea,
} from '@carbon/react';
import { useEffect, useMemo, useState } from 'react';

import FieldWithCounter from '@/components/core/FieldWithCounter';
import DetailSidePanel from '@/components/DetailSidePanel';

import { orEmpty } from '../itemsUtils';
import { downloadDocument, openDocument } from '../openDocument';

import ConfirmModal from './ConfirmModal';
import {
  OTHER,
  extensionOf,
  kindOf,
  listLabel,
  photoView,
  tileId,
  typeLabel,
  typeOptions,
  type Folder,
} from './documentFolders';
import { requiredFirst } from './requiredFirst';
import ThumbnailStrip from './ThumbnailStrip';
import { useDocumentImage } from './useDocumentImage';

import type { StructureDocument } from '../documentsResponse';
import type { FC, ReactNode, RefObject } from 'react';

import { useFileAttachmentTypeCodes } from '@/hooks/useConfiguration';
import { useDeleteDocument, useFolderFiles, useUpdateDocument } from '@/hooks/useStructureSearch';
import API from '@/services/APIs';
import { apiErrorMessage } from '@/utils/apiError';
import { formatShortDate } from '@/utils/date';
import { byteLength, overLimitError } from '@/utils/textLimits';

/** The description column, in bytes. */
const TEXT_MAX = 2000;
type Notice = { kind: 'success' | 'error'; title: string; subtitle?: string };

type Props = {
  structureId: string;
  /** The folder being viewed. */
  folder: Folder;
  /** Where the file shown is in the folder, from 0. */
  index: number;
  /** Files from before the superstructure are in the folder too. */
  includeBeforeInstall: boolean;
  /** The tile that opened the panel, focused again on close. */
  launcherRef: RefObject<HTMLElement | null>;
  /** Photo view and description can be changed here. */
  canEdit: boolean;
  canDelete: boolean;
  /** From an inspection's page: deletes go through the inspection. */
  inspectionId?: string;
  /**
   * Runs the action, or first asks "Discard unsaved changes?" while there are any — the tab owns
   * that question, as leaving can start outside the panel too (another tile, Add files).
   */
  guard: (action: () => void) => void;
  onDirtyChange: (dirty: boolean) => void;
  /** Show the file at this place in the folder. */
  onNavigate: (index: number) => void;
  /**
   * The thumbnail strip under the image: shown everywhere but Documents and photos, so it follows
   * the tab the user is on, not how the panel was opened.
   */
  showStrip?: boolean;
  onClose: () => void;
  /** The folder's last file was deleted: the panel closes, the tab says so. */
  onDeletedLast: () => void;
};

type Draft = { type: string; description: string };
type Field = keyof Draft;

const draftOf = (document: StructureDocument | undefined): Draft => ({
  type: document?.attachmentType.code ?? '',
  description: document?.description ?? '',
});

/** What is wrong with the draft, by field — checked as it changes, shown once left or at Save. */
const draftErrors = (
  draft: Draft,
  document: StructureDocument | undefined,
): Partial<Record<Field, string>> => {
  if (!document) return {};
  const list = listLabel(document).toLowerCase();
  const errors: Partial<Record<Field, string>> = {};
  if (!draft.type) errors.type = `Choose a ${list}.`;
  if (draft.type === OTHER && !draft.description.trim()) {
    errors.description = `Description is required when the ${list} is Other.`;
  } else if (overLimitError(draft.description, TEXT_MAX)) {
    errors.description = overLimitError(draft.description, TEXT_MAX);
  }
  return errors;
};

/** A field the user is typing in: ←/→ move the caret there, not the file. */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

const FILE_ICONS = { pdf: Pdf, zip: Zip, other: DocumentIcon } as const;

/** The file itself: the photo, or for a document its icon and "No preview available". */
const Preview: FC<{ structureId: string; document: StructureDocument; alt: string }> = ({
  structureId,
  document,
  alt,
}) => {
  const kind = kindOf(document);
  const image = useDocumentImage(structureId, document, true, 'full');
  if (kind !== 'photo' || image.status === 'failed') {
    const Icon = kind === 'photo' ? Image : FILE_ICONS[kind];
    return (
      <div className="documents-viewer__no-preview" data-testid="document-viewer-no-preview">
        <Icon size={48} aria-hidden="true" />
        <p>No preview available</p>
      </div>
    );
  }
  return image.status === 'ready' ? (
    <img
      className="documents-viewer__image"
      src={image.src}
      alt={alt}
      data-testid="document-viewer-image"
    />
  ) : (
    <div className="documents-viewer__image documents-viewer__image--loading" />
  );
};

/**
 * The file's actions: Open full size (a PDF's Open) in a new tab, Download, and Delete for a user
 * who may. A failure to fetch the file is reported up, to show at the top of the panel.
 */
const FileActions: FC<{
  structureId: string;
  document: StructureDocument | undefined;
  deletable: boolean;
  onDelete: () => void;
  onFailure: (notice: Notice) => void;
}> = ({ structureId, document, deletable, onDelete, onFailure }) => {
  const [busy, setBusy] = useState(false);
  const kind = document ? kindOf(document) : null;

  const withFile = async (
    action: (file: StructureDocument, fetchFile: () => Promise<Blob>) => Promise<void>,
    failure: string,
  ) => {
    if (!document) return;
    setBusy(true);
    try {
      await action(document, () => API.structureSearch.getDocumentFile(structureId, document.id));
    } catch (error) {
      onFailure({
        kind: 'error',
        title: failure,
        subtitle: apiErrorMessage(error, 'Try again in a moment.'),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="documents-viewer__actions">
      {(kind === 'photo' || kind === 'pdf') && (
        <Button
          kind="ghost"
          size="md"
          renderIcon={Launch}
          disabled={busy}
          data-testid="document-viewer-open"
          onClick={() => void withFile(openDocument, 'The file could not be opened')}
        >
          {kind === 'photo' ? 'Open full size' : 'Open'}
          <span className="cds--visually-hidden">, opens in a new tab</span>
        </Button>
      )}
      <Button
        kind="ghost"
        size="md"
        renderIcon={Download}
        disabled={busy || !document}
        data-testid="document-viewer-download"
        onClick={() => void withFile(downloadDocument, 'The file could not be downloaded')}
      >
        Download
      </Button>
      {deletable && (
        <Button
          kind="danger--ghost"
          size="md"
          renderIcon={TrashCan}
          data-testid="document-viewer-delete"
          onClick={onDelete}
        >
          Delete
        </Button>
      )}
    </div>
  );
};

/**
 * The file itself and what it is: the picture (or "No preview available"), then — read only — the
 * day it was created and its type, then its Photo view (a PDF's Document type) and description,
 * as fields for a user who may change them and as text for anyone else.
 */
const FileDetails: FC<{
  structureId: string;
  document: StructureDocument;
  editable: boolean;
  draft: Draft;
  onDraftChange: (draft: Draft) => void;
  /** The error to show beside the field, if any. */
  errorFor: (field: Field) => string | undefined;
  onLeave: (field: Field) => void;
  options: { code: string; description: string }[];
  typesLoading: boolean;
  /** Under the image: the thumbnail strip, when it shows. */
  strip?: ReactNode;
}> = ({
  structureId,
  document,
  strip,
  editable,
  draft,
  onDraftChange,
  errorFor,
  onLeave,
  options,
  typesLoading,
}) => {
  const view = photoView(document);
  const label = listLabel(document);
  const alt = [view, document.description].filter(Boolean).join(', ');
  return (
    <>
      <Preview structureId={structureId} document={document} alt={alt} />
      {strip}

      <dl className="documents-viewer__facts">
        <div>
          <dt>Created on</dt>
          <dd data-testid="document-viewer-created">
            {orEmpty(formatShortDate(document.created), 'No value')}
          </dd>
        </div>
        <div>
          <dt>Type</dt>
          <dd data-testid="document-viewer-type">{orEmpty(extensionOf(document), 'No value')}</dd>
        </div>
      </dl>

      {editable ? (
        <>
          <Select
            id="document-viewer-type"
            data-testid="document-viewer-type-select"
            labelText={requiredFirst(label, true)}
            value={draft.type}
            disabled={typesLoading}
            invalid={Boolean(errorFor('type'))}
            invalidText={errorFor('type')}
            onChange={(event) => onDraftChange({ ...draft, type: event.target.value })}
            onBlur={() => onLeave('type')}
          >
            <SelectItem value="" text="Choose an option" />
            {options.map((option) => (
              <SelectItem key={option.code} value={option.code} text={option.description} />
            ))}
          </Select>
          <FieldWithCounter used={byteLength(draft.description)} limit={TEXT_MAX}>
            <TextArea
              id="document-viewer-description"
              data-testid="document-viewer-description"
              labelText={requiredFirst('Description', draft.type === OTHER)}
              rows={4}
              value={draft.description}
              invalid={Boolean(errorFor('description'))}
              invalidText={errorFor('description')}
              onChange={(event) => onDraftChange({ ...draft, description: event.target.value })}
              onBlur={() => onLeave('description')}
            />
          </FieldWithCounter>
        </>
      ) : (
        <dl className="documents-viewer__facts documents-viewer__facts--stacked">
          <div>
            <dt>{label}</dt>
            <dd data-testid="document-viewer-view">{orEmpty(view, 'No value')}</dd>
          </div>
          <div>
            <dt>Description</dt>
            <dd data-testid="document-viewer-description-text">
              {orEmpty(document.description, 'No value')}
            </dd>
          </div>
        </dl>
      )}
    </>
  );
};

/**
 * The viewer: a 640px side panel beside the page, opened from a tile. Its title is the folder's
 * name; "4 of 22" counts every file in the folder, and previous/next (or ←/→) stay within it. The
 * folder's files are the grid's own fetch.
 *
 * <p>Under the file, read only, the day it was created and its type, then its Photo view (a PDF's
 * Document type) and description — editable, with Cancel / Save changes, for a user who may edit
 * them. Save keeps the panel open, with "Changes saved" at the top, so the user can move on.
 *
 * <p>Open full size (a PDF's Open) shows the file in a new tab; Download saves it; Delete asks
 * first, then shows the next file — or, for the folder's last, closes the panel.
 */
const DocumentViewer: FC<Props> = ({
  structureId,
  folder,
  index,
  includeBeforeInstall,
  launcherRef,
  canEdit,
  canDelete,
  inspectionId,
  guard,
  onDirtyChange,
  onNavigate,
  onClose,
  onDeletedLast,
  showStrip = false,
}) => {
  const types = useFileAttachmentTypeCodes();
  const update = useUpdateDocument(structureId);
  const remove = useDeleteDocument(structureId, inspectionId);

  const files = useFolderFiles(structureId, folder.key, includeBeforeInstall);
  // Another folder's (or the toggle's other) files while these load are not this file.
  const loaded = files.isPlaceholderData ? undefined : files.data?.documents;
  const document = loaded?.[index];
  const total = loaded?.length ?? folder.photos + folder.documents;

  const [draft, setDraft] = useState<Draft>(() => draftOf(document));
  const [draftFor, setDraftFor] = useState(document?.id ?? null);
  const [left, setLeft] = useState<ReadonlySet<Field>>(() => new Set());
  const [submitted, setSubmitted] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Another file: its own values, nothing left or submitted yet.
  if (draftFor !== (document?.id ?? null)) {
    setDraftFor(document?.id ?? null);
    setDraft(draftOf(document));
    setLeft(new Set());
    setSubmitted(false);
  }

  // Past the end once loaded — files deleted elsewhere: the last there is, or none.
  const gone = loaded !== undefined && !document;
  useEffect(() => {
    if (!gone) return;
    if (total === 0) onClose();
    else onNavigate(total - 1);
  }, [gone, total, onClose, onNavigate]);

  const editable = canEdit && document !== undefined && !document.auditRecord;
  const deletable = canDelete && document !== undefined && !document.auditRecord;
  const saved = draftOf(document);
  const dirty = editable && (draft.type !== saved.type || draft.description !== saved.description);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const errors = draftErrors(draft, document);
  const shown = (field: Field) => (submitted || left.has(field) ? errors[field] : undefined);

  // A PDF's Document types, any other file's Photo views. A stored type neither list offers —
  // expired, or from legacy — is still the file's, so it stays in the list, chosen.
  const options = useMemo(() => {
    const listed = document ? typeOptions(types.data, kindOf(document) === 'pdf') : [];
    const stored = document?.attachmentType;
    return stored?.code && !listed.some((option) => option.code === stored.code)
      ? [{ code: stored.code, description: stored.description ?? stored.code }, ...listed]
      : listed;
  }, [types.data, document]);

  const previous = index > 0 ? index - 1 : undefined;
  const next = index < total - 1 ? index + 1 : undefined;
  const go = (target: number | undefined) => {
    if (target === undefined) return;
    guard(() => {
      setNotice(null);
      onNavigate(target);
    });
  };

  const view = document ? photoView(document) : '';
  const date = formatShortDate(document?.created);

  const save = () => {
    if (!document) return;
    setSubmitted(true);
    if (Object.keys(errors).length > 0) {
      requestAnimationFrame(() => {
        const field = Object.keys(errors)[0] as Field;
        window.document.getElementById(`document-viewer-${field}`)?.focus();
      });
      return;
    }
    setNotice(null);
    update.mutate(
      {
        fileId: document.id,
        request: { attachmentTypeCode: draft.type, description: draft.description },
      },
      {
        onSuccess: () => {
          setSubmitted(false);
          setLeft(new Set());
          setNotice({ kind: 'success', title: 'Changes saved' });
        },
        onError: (error) =>
          setNotice({
            kind: 'error',
            title: 'The changes were not saved',
            subtitle: apiErrorMessage(error, 'Try again, or contact support if this continues.'),
          }),
      },
    );
  };

  const cancel = () => {
    if (!dirty) {
      onClose();
      return;
    }
    guard(() => {
      setDraft(saved);
      setLeft(new Set());
      setSubmitted(false);
    });
  };

  const deleteFile = () => {
    if (!document) return;
    const remaining = total - 1;
    remove.mutate(document.id, {
      onSuccess: () => {
        setConfirmDelete(false);
        if (remaining === 0) {
          onDeletedLast();
          return;
        }
        // The file that took its place, or the one before when it was the last.
        onNavigate(Math.min(index, remaining - 1));
        setNotice({ kind: 'success', title: 'File deleted' });
      },
      onError: (error) => {
        setConfirmDelete(false);
        setNotice({
          kind: 'error',
          title: 'The file was not deleted',
          subtitle: apiErrorMessage(error, 'Try again, or contact support if this continues.'),
        });
      },
    });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (isTyping(event.target) || confirmDelete) return;
    event.preventDefault();
    go(event.key === 'ArrowLeft' ? previous : next);
  };

  return (
    <>
      <DetailSidePanel
        open
        title={folder.title}
        size="lg"
        className="documents-viewer"
        // A text button: an icon-only one opens its tooltip on focus, which takes the first Esc.
        initialFocusSelector='[data-testid="document-viewer-download"]'
        launcherRef={launcherRef}
        fallbackFocusSelector={[
          ...(document ? [`#${tileId(document)}`] : []),
          '[data-documents-focus-fallback]',
        ]}
        busy={update.isPending || remove.isPending}
        onClose={() => guard(onClose)}
        onKeyDown={onKeyDown}
        testId="document-viewer"
        actions={
          editable
            ? [
                { label: 'Cancel', kind: 'tertiary', onClick: cancel },
                {
                  label: update.isPending ? 'Saving…' : 'Save changes',
                  kind: 'primary',
                  loading: update.isPending,
                  onClick: save,
                },
              ]
            : undefined
        }
      >
        <div className="documents-viewer__body">
          <div className="documents-viewer__toolbar">
            <div className="documents-viewer__nav">
              <Button
                kind="ghost"
                size="md"
                hasIconOnly
                renderIcon={ChevronLeft}
                iconDescription="Previous file"
                tooltipPosition="bottom"
                disabled={previous === undefined}
                onClick={() => go(previous)}
                data-testid="document-viewer-previous"
              />
              <span className="documents-viewer__count" data-testid="document-viewer-count">
                {index + 1} of {total}
              </span>
              <Button
                kind="ghost"
                size="md"
                hasIconOnly
                renderIcon={ChevronRight}
                iconDescription="Next file"
                tooltipPosition="bottom"
                disabled={next === undefined}
                onClick={() => go(next)}
                data-testid="document-viewer-next"
              />
            </div>
            <FileActions
              structureId={structureId}
              document={document}
              deletable={deletable}
              onDelete={() => setConfirmDelete(true)}
              onFailure={setNotice}
            />
          </div>

          {notice && (
            <InlineNotification
              kind={notice.kind}
              lowContrast
              role="status"
              title={notice.title}
              subtitle={notice.subtitle}
              onClose={() => {
                setNotice(null);
                return true;
              }}
              data-testid="document-viewer-notice"
            />
          )}

          {document ? (
            <FileDetails
              structureId={structureId}
              document={document}
              editable={editable}
              draft={draft}
              onDraftChange={setDraft}
              errorFor={shown}
              onLeave={(field) => setLeft(new Set(left).add(field))}
              options={options}
              typesLoading={types.isLoading}
              strip={
                showStrip &&
                loaded &&
                loaded.length > 0 && (
                  <ThumbnailStrip
                    structureId={structureId}
                    files={loaded}
                    index={index}
                    onSelect={(target) => go(target)}
                  />
                )
              }
            />
          ) : (
            <div data-testid="document-viewer-loading">
              <SkeletonPlaceholder className="documents-viewer__image documents-viewer__image--loading" />
              <SkeletonText paragraph lineCount={3} />
            </div>
          )}
        </div>
      </DetailSidePanel>

      <ConfirmModal
        open={confirmDelete}
        heading="Delete file?"
        confirmText="Delete"
        cancelText="Cancel"
        loading={remove.isPending}
        onConfirm={deleteFile}
        onCancel={() => setConfirmDelete(false)}
        message={
          document
            ? `“${view}” (${typeLabel(document)}, ${date || 'no date'}) will be deleted. This action cannot be undone.`
            : ''
        }
      />
    </>
  );
};

export default DocumentViewer;
