import { Add } from '@carbon/icons-react';
import {
  Button,
  DataTableSkeleton,
  InlineNotification,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableExpandedRow,
  TableExpandHeader,
  TableExpandRow,
  TableHead,
  TableHeader,
  TableRow,
  Toggle,
} from '@carbon/react';
import { useCallback, useRef, useState } from 'react';

import AddFilesPanel from './documents/AddFilesPanel';
import ConfirmModal from './documents/ConfirmModal';
import {
  STRUCTURE_FOLDER,
  buildFolders,
  inspectionFolderTitle,
  type Folder,
} from './documents/documentFolders';
import DocumentViewer from './documents/DocumentViewer';
import EmptyFiles from './documents/EmptyFiles';
import FolderGrid from './documents/FolderGrid';
import { orEmpty } from './itemsUtils';

import './documents/documents.scss';

import type { StructureDocument } from './documentsResponse';
import type { FC, ReactNode } from 'react';

import { keepOpenPanel } from '@/components/DetailSidePanel/onePanel';
import { useAuthorization } from '@/hooks/useAuthorization';
import { useDocumentFolders } from '@/hooks/useStructureSearch';
import { apiErrorMessage } from '@/utils/apiError';
import { formatShortDate } from '@/utils/date';

type Props = {
  structureId: string;
  /** The structure's number, for Add files' "To Structure 62-001". */
  structureName: string | null;
  /** True once the tab has been opened; nothing is fetched before. */
  opened: boolean;
  /**
   * On an inspection's page: the inspection. Its folder comes first, open; files are added to it;
   * there is no editing of a file's details, as legacy's inspection tab has none.
   */
  inspection?: { id: string; date: string | null };
  /** On an inspection's page: Reviewed or Accepted, so no Add files — Delete stays, as legacy. */
  addLocked?: boolean;
  /**
   * On an inspection's page, when another tab is showing: the viewer, still open, shows its
   * thumbnail strip.
   */
  showStrip?: boolean;
};

type Notice = { kind: 'success' | 'error'; title: string };

const TOGGLE_ID = 'documents-show-early';

const HEADERS = [
  { key: 'folder', header: 'Folder' },
  { key: 'photos', header: 'Photos' },
  { key: 'documents', header: 'Documents' },
  { key: 'lastAdded', header: 'Last added' },
];

/**
 * Who may do what: on the structure page, Add files and Delete from Level 2 and editing a file's
 * details from Level 1; on an inspection's, Add files from Level 1 and Delete from Level 2, both
 * until it is reviewed — the reviewed record is locked whole (UX handoff, 2026-12-10) — and no
 * editing.
 */
const permissions = (
  { canEdit, canDelete }: { canEdit: boolean; canDelete: boolean },
  onInspection: boolean,
  addLocked: boolean,
) => {
  if (onInspection) {
    return { canAdd: canEdit && !addLocked, canEdit: false, canDelete: canDelete && !addLocked };
  }
  return { canAdd: canDelete && !addLocked, canEdit, canDelete };
};

/**
 * One folder's row — its name, counts and last added — and, when open, its files under it. A
 * folder with no files has nothing to open: the expand cell stays, empty, so the columns line up.
 */
const FolderRow: FC<{
  folder: Folder;
  open: boolean;
  onToggle: (open: boolean) => void;
  children: ReactNode;
}> = ({ folder, open, onToggle, children }) => {
  const counts = (
    <>
      <TableCell>{folder.title}</TableCell>
      <TableCell>{folder.photos}</TableCell>
      <TableCell>{folder.documents}</TableCell>
      <TableCell>{orEmpty(formatShortDate(folder.lastAdded), 'No value')}</TableCell>
    </>
  );
  if (folder.photos + folder.documents === 0) {
    return (
      <TableRow data-testid={`documents-folder-${folder.key}`}>
        <TableCell className="cds--table-expand" />
        {counts}
      </TableRow>
    );
  }
  const action = `${open ? 'Collapse' : 'Expand'} ${folder.title}`;
  return (
    <>
      <TableExpandRow
        isExpanded={open}
        onExpand={() => onToggle(!open)}
        aria-label={action}
        aria-controls={`documents-grid-${folder.key}`}
        expandIconDescription={action}
        data-testid={`documents-folder-${folder.key}`}
      >
        {counts}
      </TableExpandRow>
      {open && (
        <TableExpandedRow colSpan={HEADERS.length + 1} className="documents-folder__expanded">
          {children}
        </TableExpandedRow>
      )}
    </>
  );
};

/**
 * The Documents and photos tab, on the structure page and on an inspection's: a table of folders —
 * one for each inspection with files, then the structure's own — each opening onto a grid of
 * tiles — the whole folder at once, each picture loading as it scrolls into view. A tile opens the viewer beside the
 * page; Add files opens its own panel. One panel at a time: moving from a file with unsaved changes
 * asks first.
 *
 * <p>Files from before the current superstructure are left out by the server until the toggle asks
 * for them.
 *
 * <p>Who may do what is as today: on the structure page, Add files and Delete from Level 2, editing
 * a file's details from Level 1; on an inspection's, Add files from Level 1 until it is reviewed,
 * Delete from Level 2, no editing. An audit record is never edited or deleted.
 */
const DocumentsTab: FC<Props> = ({
  structureId,
  structureName,
  opened,
  inspection,
  addLocked = false,
  showStrip = false,
}) => {
  const [showEarly, setShowEarly] = useState(false);
  const loaded = useDocumentFolders(structureId, opened, showEarly);
  const authorization = useAuthorization();
  const { canAdd, canEdit, canDelete } = permissions(
    authorization,
    inspection !== undefined,
    addLocked,
  );

  // On an inspection's page its own folder starts open; on the structure page all start closed.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(inspection ? [inspection.id] : []),
  );
  /** Folders whose last file was deleted here: they stay, empty, rather than vanish. */
  const [emptied, setEmptied] = useState<ReadonlyMap<string, string | null>>(() => new Map());
  /** The file in the viewer, by its folder and its place in it. */
  const [viewing, setViewing] = useState<{ folder: string; index: number } | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [viewerDirty, setViewerDirty] = useState(false);
  /** What the user did while the viewer had unsaved changes, done once they discard them. */
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);
  const tileLauncher = useRef<HTMLElement | null>(null);
  const addLauncher = useRef<HTMLElement | null>(null);

  const guard = useCallback(
    (action: () => void) => {
      if (viewerDirty) setPendingLeave(() => action);
      else action();
    },
    [viewerDirty],
  );

  const expand = (key: string, open: boolean) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (open) next.add(key);
      else next.delete(key);
      return next;
    });

  const openFile = (document: StructureDocument, tile: HTMLElement, index: number) =>
    guard(() => {
      tileLauncher.current = tile;
      setAdding(false);
      setViewing({ folder: document.inspectionId ?? STRUCTURE_FOLDER, index });
    });

  /** The viewer moved to another file in its folder. */
  const viewAt = useCallback(
    (index: number) => setViewing((current) => current && { ...current, index }),
    [],
  );

  const openAdd = (button: HTMLElement) =>
    guard(() => {
      addLauncher.current = button;
      setViewing(null);
      setViewerDirty(false);
      setAdding(true);
    });

  const closeViewer = useCallback(() => {
    setViewing(null);
    setViewerDirty(false);
  }, []);

  const showHidden = () => {
    setShowEarly(true);
    requestAnimationFrame(() => window.document.getElementById(TOGGLE_ID)?.focus());
  };

  /** Small in the table's toolbar; md in the empty state, beside Show hidden files. */
  const addButton = (size: 'sm' | 'md') =>
    canAdd && (
      <Button
        kind="tertiary"
        size={size}
        renderIcon={Add}
        data-testid="structure-documents-add"
        onClick={(event) => openAdd(event.currentTarget)}
      >
        Add files
      </Button>
    );

  const noticeBanner = notice && (
    <InlineNotification
      kind={notice.kind}
      lowContrast
      role="status"
      title={notice.title}
      onClose={() => {
        setNotice(null);
        return true;
      }}
      data-testid="documents-notice"
    />
  );

  if (loaded.isError) {
    return (
      <div className="structure-detail__tab-panel" data-testid="structure-documents-tab">
        <InlineNotification
          kind="error"
          lowContrast
          hideCloseButton
          title="Documents and photos could not be loaded"
          subtitle={apiErrorMessage(loaded.error, 'Try again in a moment.')}
          data-testid="structure-documents-error"
        />
      </div>
    );
  }

  if (!loaded.data) {
    return (
      <div className="structure-detail__tab-panel" data-testid="structure-documents-loading">
        <DataTableSkeleton
          headers={HEADERS}
          columnCount={HEADERS.length + 1}
          rowCount={3}
          showHeader={false}
          showToolbar={false}
        />
      </div>
    );
  }

  const { hiddenCount: hidden } = loaded.data;
  const server = loaded.data.folders;
  // Emptied here and still not listed: kept, empty.
  const stillEmpty = new Map(
    [...emptied].filter(([key]) => !server.some((folder) => folder.key === key)),
  );
  const folders = buildFolders(server, { current: inspection, emptied: stillEmpty });
  const viewedFolder = viewing
    ? folders.find((folder) => folder.key === viewing.folder)
    : undefined;
  if (viewing && (!viewedFolder || viewedFolder.photos + viewedFolder.documents === 0)) {
    // Gone from the list — hidden by the toggle, or emptied elsewhere.
    setViewing(null);
    setViewerDirty(false);
  }

  const destination = inspection
    ? `To ${inspectionFolderTitle(inspection.date)}`
    : `To Structure ${structureName ?? ''}`.trim();
  const showEmptyState = server.length === 0 && stillEmpty.size === 0 && !showEarly;
  const lockedNote = addLocked && authorization.canEdit && (
    <p className="structure-detail__card-note" data-testid="structure-documents-locked">
      This inspection has been reviewed: files can no longer be added to it or deleted from it.
    </p>
  );

  return (
    <div className="structure-detail__tab-panel" data-testid="structure-documents-tab">
      {/* Where focus lands when the panel closes and what opened it has gone. */}
      <div tabIndex={-1} data-documents-focus-fallback className="documents-tab__notices">
        {noticeBanner}
      </div>
      {lockedNote}

      {showEmptyState ? (
        <EmptyFiles
          hidden={hidden}
          where={inspection ? 'inspection' : 'structure'}
          onShowHidden={showHidden}
          addButton={addButton('md')}
        />
      ) : (
        <>
          <div className="documents-toolbar">
            <div className="documents-toolbar__filters">
              {(hidden > 0 || showEarly) && (
                <Toggle
                  id={TOGGLE_ID}
                  size="sm"
                  hideLabel
                  labelText={`Show files from before the current superstructure (${hidden})`}
                  toggled={showEarly}
                  onToggle={(checked) => setShowEarly(checked)}
                />
              )}
            </div>
            {addButton('sm')}
          </div>

          <TableContainer className="documents-table">
            <Table size="md" aria-label="Documents and photos">
              <TableHead>
                <TableRow>
                  <TableExpandHeader aria-label="Expand" />
                  {HEADERS.map(({ key, header }) => (
                    <TableHeader key={key}>{header}</TableHeader>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {folders.map((folder) => (
                  <FolderRow
                    key={folder.key}
                    folder={folder}
                    open={expanded.has(folder.key)}
                    onToggle={(open) => expand(folder.key, open)}
                  >
                    <FolderGrid
                      structureId={structureId}
                      folder={folder}
                      includeBeforeInstall={showEarly}
                      currentIndex={viewing?.folder === folder.key ? viewing.index : null}
                      onOpen={openFile}
                    />
                  </FolderRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}

      {viewing && viewedFolder && (
        <DocumentViewer
          structureId={structureId}
          folder={viewedFolder}
          index={viewing.index}
          includeBeforeInstall={showEarly}
          launcherRef={tileLauncher}
          canEdit={canEdit}
          canDelete={canDelete}
          inspectionId={inspection?.id}
          guard={guard}
          onDirtyChange={setViewerDirty}
          onNavigate={viewAt}
          showStrip={showStrip}
          onClose={closeViewer}
          onDeletedLast={() => {
            setEmptied((current) =>
              new Map(current).set(viewedFolder.key, viewedFolder.inspectionDate),
            );
            closeViewer();
            setNotice({ kind: 'success', title: 'File deleted' });
          }}
        />
      )}

      {adding && (
        <AddFilesPanel
          structureId={structureId}
          inspectionId={inspection?.id}
          destination={destination}
          launcherRef={addLauncher}
          onClose={() => setAdding(false)}
          onAdded={(count) => {
            setAdding(false);
            expand(inspection?.id ?? STRUCTURE_FOLDER, true);
            setEmptied(new Map());
            setNotice({
              kind: 'success',
              title: count === 1 ? '1 file added' : `${count} files added`,
            });
          }}
        />
      )}

      <ConfirmModal
        open={pendingLeave !== null}
        heading="Discard unsaved changes?"
        confirmText="Discard changes"
        cancelText="Keep editing"
        onConfirm={() => {
          const action = pendingLeave;
          setPendingLeave(null);
          setViewerDirty(false);
          action?.();
        }}
        onCancel={() => {
          setPendingLeave(null);
          // The panel stays: one waiting to open in its place does not.
          keepOpenPanel();
        }}
        message="You have unsaved changes to this file. If you continue, they will be lost."
      />
    </div>
  );
};

export default DocumentsTab;
