import { InlineNotification, Pagination, SkeletonPlaceholder } from '@carbon/react';
import { useEffect } from 'react';

import DocumentTile from './DocumentTile';

import type { Folder } from './documentFolders';
import type { StructureDocument } from '../documentsResponse';
import type { FC } from 'react';

import { FOLDER_PAGE_SIZE, useFolderFiles } from '@/hooks/useStructureSearch';
import { apiErrorMessage } from '@/utils/apiError';

type Props = {
  structureId: string;
  folder: Folder;
  includeBeforeInstall: boolean;
  /** The page shown, from 0 — the tab's, so the viewer can move it. */
  page: number;
  onPageChange: (page: number) => void;
  /** The place in the folder of the file open in the viewer, if it is in this folder. */
  currentIndex: number | null;
  onOpen: (document: StructureDocument, tile: HTMLElement, index: number) => void;
};

/**
 * An open folder's tiles, {@link FOLDER_PAGE_SIZE} at a time, fetched a page at a time from the
 * server, with Carbon's Pagination under them once there is more than one page. The page shown
 * stays while the next loads.
 */
const FolderGrid: FC<Props> = ({
  structureId,
  folder,
  includeBeforeInstall,
  page,
  onPageChange,
  currentIndex,
  onOpen,
}) => {
  const files = useFolderFiles(structureId, folder.key, includeBeforeInstall, page);
  const data = files.data;

  // A page left empty — its last file deleted, or hidden: back to the last page there is.
  const lastPage = data ? Math.max(0, data.totalPages - 1) : 0;
  useEffect(() => {
    if (data && !files.isPlaceholderData && page > lastPage) onPageChange(lastPage);
  }, [data, files.isPlaceholderData, page, lastPage, onPageChange]);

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

  const expected = Math.min(FOLDER_PAGE_SIZE, folder.photos + folder.documents) || 1;
  return (
    <div className="documents-folder" data-testid={`documents-grid-${folder.key}`}>
      <div
        id={`documents-grid-${folder.key}`}
        className="documents-grid"
        aria-busy={files.isFetching}
      >
        {data
          ? data.content.map((file, position) => {
              const index = data.pageNumber * data.pageSize + position;
              return (
                <DocumentTile
                  key={file.id}
                  structureId={structureId}
                  document={file}
                  current={currentIndex === index}
                  onOpen={(document, tile) => onOpen(document, tile, index)}
                />
              );
            })
          : Array.from({ length: expected }, (_, position) => (
              <SkeletonPlaceholder
                key={position}
                className="documents-tile documents-tile--skeleton"
              />
            ))}
      </div>
      {data && data.totalElements > FOLDER_PAGE_SIZE && (
        <Pagination
          className="documents-folder__pagination"
          page={page + 1}
          pageSize={FOLDER_PAGE_SIZE}
          pageSizes={[FOLDER_PAGE_SIZE]}
          pageSizeInputDisabled
          totalItems={data.totalElements}
          itemRangeText={(min, max, total) => `${min}–${max} of ${total} files`}
          onChange={({ page: next }) => onPageChange(next - 1)}
        />
      )}
    </div>
  );
};

export default FolderGrid;
