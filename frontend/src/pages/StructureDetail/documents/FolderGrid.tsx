import { InlineNotification, SkeletonPlaceholder } from '@carbon/react';

import DocumentTile from './DocumentTile';

import type { Folder } from './documentFolders';
import type { StructureDocument } from '../documentsResponse';
import type { FC } from 'react';

import { useFolderFiles } from '@/hooks/useStructureSearch';
import { apiErrorMessage } from '@/utils/apiError';

type Props = {
  structureId: string;
  folder: Folder;
  includeBeforeInstall: boolean;
  /** The place in the folder of the file open in the viewer, if it is in this folder. */
  currentIndex: number | null;
  onOpen: (document: StructureDocument, tile: HTMLElement, index: number) => void;
};

/**
 * An open folder's tiles — every one of them from the start, with its name and date, so the whole
 * folder is on the page. Only the pictures load as the user scrolls: each tile fetches its
 * thumbnail as it comes into view.
 */
const FolderGrid: FC<Props> = ({
  structureId,
  folder,
  includeBeforeInstall,
  currentIndex,
  onOpen,
}) => {
  const files = useFolderFiles(structureId, folder.key, includeBeforeInstall);
  const documents = files.data?.documents;

  if (files.isError) {
    return (
      <InlineNotification
        kind="error"
        lowContrast
        hideCloseButton
        title="These files could not be loaded"
        subtitle={apiErrorMessage(files.error, 'Try again in a moment.')}
        data-testid={`documents-grid-error-${folder.key}`}
      />
    );
  }

  return (
    <div
      id={`documents-grid-${folder.key}`}
      className="documents-grid"
      aria-busy={files.isFetching}
      data-testid={`documents-grid-${folder.key}`}
    >
      {documents
        ? documents.map((file, index) => (
            <DocumentTile
              key={file.id}
              structureId={structureId}
              document={file}
              current={currentIndex === index}
              onOpen={(document, tile) => onOpen(document, tile, index)}
            />
          ))
        : Array.from({ length: folder.photos + folder.documents || 1 }, (_, position) => (
            <SkeletonPlaceholder
              key={position}
              className="documents-tile documents-tile--skeleton"
            />
          ))}
    </div>
  );
};

export default FolderGrid;
