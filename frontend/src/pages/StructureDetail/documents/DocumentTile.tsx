import { Image, Pdf, Zip, Document as DocumentIcon } from '@carbon/icons-react';
import { ClickableTile } from '@carbon/react';
import { useEffect, useRef, useState } from 'react';

import { kindOf, photoView, tileId } from './documentFolders';
import { useDocumentImage } from './useDocumentImage';

import type { StructureDocument } from '../documentsResponse';
import type { FC } from 'react';

import { formatShortDate } from '@/utils/date';

type Props = {
  structureId: string;
  document: StructureDocument;
  /** The file open in the viewer: its tile is highlighted. */
  current: boolean;
  onOpen: (document: StructureDocument, tile: HTMLElement) => void;
};

/** A document's icon in place of a picture: Carbon's file-type icon, or a plain file. */
const FILE_ICONS = { pdf: Pdf, zip: Zip, other: DocumentIcon } as const;

/**
 * Whether the element has come near the viewport, so the photo is fetched only then: there is no
 * thumbnail endpoint, and a folder can hold dozens of full-size photos.
 */
const useNearViewport = (element: HTMLElement | null): boolean => {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !element) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: '200px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, near]);
  return near;
};

/** The picture area: the photo, or the file-type icon for a document or a photo that won't load. */
const TileImage = ({
  structureId,
  document,
  visible,
}: {
  structureId: string;
  document: StructureDocument;
  visible: boolean;
}) => {
  const kind = kindOf(document);
  const image = useDocumentImage(structureId, document, visible, 'thumbnail');
  if (kind !== 'photo') {
    const Icon = FILE_ICONS[kind];
    return (
      <span className="documents-tile__image documents-tile__image--icon">
        <Icon size={32} aria-hidden="true" />
      </span>
    );
  }
  if (image.status === 'failed') {
    return (
      <span
        className="documents-tile__image documents-tile__image--icon"
        data-testid="document-tile-image-failed"
      >
        <Image size={32} aria-hidden="true" />
      </span>
    );
  }
  return image.status === 'ready' ? (
    // Decorative: the tile's own name says what it shows.
    <img
      className="documents-tile__image"
      src={image.src}
      alt=""
      data-testid="document-tile-image"
    />
  ) : (
    <span className="documents-tile__image documents-tile__image--loading" />
  );
};

/**
 * One file in a folder's grid: a 160px Carbon ClickableTile — its picture (4:3), its Photo View with
 * any description after it (two lines at most), and the day it was created. The whole tile opens
 * the viewer: a button, by Enter or Space too, named "[photo view], [date]".
 */
const DocumentTile: FC<Props> = ({ structureId, document, current, onOpen }) => {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const visible = useNearViewport(element);
  const self = useRef<HTMLElement | null>(null);
  const view = photoView(document);
  const date = formatShortDate(document.created);

  return (
    <ClickableTile
      ref={(node: HTMLAnchorElement | null) => {
        self.current = node;
        setElement(node);
      }}
      id={tileId(document)}
      role="button"
      aria-label={[view, date].filter(Boolean).join(', ')}
      aria-current={current ? 'true' : undefined}
      className={current ? 'documents-tile documents-tile--current' : 'documents-tile'}
      data-testid={tileId(document)}
      onClick={() => {
        if (self.current) onOpen(document, self.current);
      }}
    >
      <TileImage structureId={structureId} document={document} visible={visible} />
      <span className="documents-tile__text">
        <span className="documents-tile__view">
          {view}
          {document.description && (
            <span className="documents-tile__description"> · {document.description}</span>
          )}
        </span>
        <span className="documents-tile__date">{date}</span>
      </span>
    </ClickableTile>
  );
};

export default DocumentTile;
