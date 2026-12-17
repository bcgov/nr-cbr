import { SkeletonText } from '@carbon/react';
import { useCallback, useState } from 'react';

import DetailSidePanel from '@/components/DetailSidePanel';
import ConfirmModal from '@/pages/StructureDetail/documents/ConfirmModal';
import DocumentViewer from '@/pages/StructureDetail/documents/DocumentViewer';

import type { FC, RefObject } from 'react';

import { keepOpenPanel } from '@/components/DetailSidePanel/onePanel';
import { useAuthorization } from '@/hooks/useAuthorization';
import { useDocumentFolders } from '@/hooks/useStructureSearch';
import { buildFolders } from '@/pages/StructureDetail/documents/documentFolders';

/**
 * The record's photo panel (INS-01b): the Documents and photos viewer, built at page level so it
 * stays open, on the same file, as the tabs change. It shows this inspection's files, from the
 * first. Opened and closed by the header's View photos / Hide photos.
 */
const PhotoPanel: FC<{
  structureId: string;
  inspection: { id: string; date: string | null };
  launcherRef: RefObject<HTMLElement | null>;
  /** Reviewed or Accepted: no file is deleted from its page. */
  locked: boolean;
  /** Everywhere but Documents and photos: the thumbnail strip follows the tab. */
  showStrip: boolean;
  onClose: () => void;
}> = ({ structureId, inspection, launcherRef, locked, showStrip, onClose }) => {
  const authorization = useAuthorization();
  const loaded = useDocumentFolders(structureId, true, false);
  const [index, setIndex] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);

  const guard = useCallback(
    (action: () => void) => {
      if (dirty) setPendingLeave(() => action);
      else action();
    },
    [dirty],
  );

  const folder = loaded.data
    ? buildFolders(loaded.data.folders, { current: inspection }).find(
        (each) => each.key === inspection.id,
      )
    : undefined;
  const empty = folder !== undefined && folder.photos + folder.documents === 0;

  return (
    <>
      {folder && !empty ? (
        <DocumentViewer
          structureId={structureId}
          folder={folder}
          index={index}
          includeBeforeInstall={false}
          launcherRef={launcherRef}
          // As on the inspection's Documents and photos tab: no editing, Delete from Level 2 until
          // it is reviewed.
          canEdit={false}
          canDelete={authorization.canDelete && !locked}
          inspectionId={inspection.id}
          guard={guard}
          onDirtyChange={setDirty}
          onNavigate={setIndex}
          showStrip={showStrip}
          onClose={onClose}
          onDeletedLast={onClose}
        />
      ) : (
        <DetailSidePanel
          open
          title="Photos"
          size="lg"
          launcherRef={launcherRef}
          fallbackFocusSelector="[data-testid='inspection-view-photos']"
          onClose={onClose}
          testId="inspection-photo-panel"
        >
          {loaded.isPending ? (
            <SkeletonText paragraph lineCount={4} />
          ) : (
            <p className="structure-detail__empty">
              {loaded.isError
                ? 'The photos could not be loaded.'
                : 'No photos or documents have been added to this inspection.'}
            </p>
          )}
        </DetailSidePanel>
      )}
      <ConfirmModal
        open={pendingLeave !== null}
        heading="Discard unsaved changes?"
        confirmText="Discard changes"
        cancelText="Keep editing"
        onConfirm={() => {
          const action = pendingLeave;
          setPendingLeave(null);
          setDirty(false);
          action?.();
        }}
        onCancel={() => {
          setPendingLeave(null);
          // The panel stays: one waiting to open in its place does not.
          keepOpenPanel();
        }}
        message="You have unsaved changes to this file. If you continue, they will be lost."
      />
    </>
  );
};

export default PhotoPanel;
