import {
  ChevronLeft,
  ChevronRight,
  Document as DocumentIcon,
  Image,
  Pdf,
  Zip,
} from '@carbon/icons-react';
import { Button } from '@carbon/react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { kindOf, photoView } from './documentFolders';
import { useDocumentImage } from './useDocumentImage';

import type { StructureDocument } from '../documentsResponse';
import type { FC } from 'react';

const FILE_ICONS = { pdf: Pdf, zip: Zip, other: DocumentIcon } as const;

/** One file's thumbnail: the photo's small JPEG, or its file-type icon. */
const Thumbnail: FC<{ structureId: string; document: StructureDocument }> = ({
  structureId,
  document,
}) => {
  const kind = kindOf(document);
  const image = useDocumentImage(structureId, document, kind === 'photo', 'thumbnail');
  if (kind !== 'photo' || image.status === 'failed') {
    const Icon = kind === 'photo' ? Image : FILE_ICONS[kind];
    return (
      <span className="documents-strip__image documents-strip__image--icon">
        <Icon size={24} aria-hidden="true" />
      </span>
    );
  }
  return image.status === 'ready' ? (
    <img className="documents-strip__image" src={image.src} alt="" />
  ) : (
    <span className="documents-strip__image documents-strip__image--loading" />
  );
};

/**
 * The viewer's thumbnail strip (INS-01b), under the image, outside Documents and photos: every file
 * of the open file's folder, in the viewer's order, the open one outlined. The arrows scroll the
 * strip a page at a time without changing the open file, and are disabled at each end; moving to
 * another file — previous / next, or a thumbnail — scrolls it into view.
 */
const ThumbnailStrip: FC<{
  structureId: string;
  files: StructureDocument[];
  index: number;
  onSelect: (index: number) => void;
}> = ({ structureId, files, index, onSelect }) => {
  const track = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const element = track.current;
    if (!element) return;
    setEnds({
      start: element.scrollLeft <= 1,
      end: element.scrollLeft + element.clientWidth >= element.scrollWidth - 1,
    });
  }, []);

  useEffect(() => {
    measure();
    const element = track.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [measure, files.length]);

  // The open file stays in view as it changes.
  useEffect(() => {
    const open = track.current?.querySelector<HTMLElement>('[aria-current="true"]');
    open?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [index]);

  const page = (direction: 1 | -1) => {
    const element = track.current;
    if (!element) return;
    element.scrollBy({ left: direction * element.clientWidth, behavior: 'smooth' });
  };

  return (
    <div className="documents-strip" data-testid="document-viewer-strip">
      <Button
        kind="ghost"
        size="md"
        hasIconOnly
        renderIcon={ChevronLeft}
        iconDescription="Scroll thumbnails left"
        tooltipPosition="top"
        disabled={ends.start}
        onClick={() => page(-1)}
        data-testid="document-viewer-strip-left"
      />
      <div className="documents-strip__track" ref={track} onScroll={measure}>
        {files.map((file, position) => (
          <button
            key={file.id}
            type="button"
            className="documents-strip__item"
            aria-current={position === index ? 'true' : undefined}
            aria-label={`${photoView(file) || file.filename || 'File'}, ${position + 1} of ${files.length}`}
            onClick={() => onSelect(position)}
            data-testid={`document-viewer-strip-${file.id}`}
          >
            <Thumbnail structureId={structureId} document={file} />
          </button>
        ))}
      </div>
      <Button
        kind="ghost"
        size="md"
        hasIconOnly
        renderIcon={ChevronRight}
        iconDescription="Scroll thumbnails right"
        tooltipPosition="top"
        disabled={ends.end}
        onClick={() => page(1)}
        data-testid="document-viewer-strip-right"
      />
    </div>
  );
};

export default ThumbnailStrip;
