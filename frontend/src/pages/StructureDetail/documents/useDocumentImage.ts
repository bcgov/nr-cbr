import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { isPhoto } from './documentFolders';

import type { StructureDocument } from '../documentsResponse';

import API from '@/services/APIs';

/**
 * A photo to draw: its server-made thumbnail for a tile, a small JPEG, or the whole file for the
 * viewer. A tile's is fetched only once it scrolls into view (`enabled`). Its own key, outside the
 * structure's: refreshing the list after a save must not fetch every photo again — a file's bytes
 * never change once added.
 *
 * @returns the image's object URL once it has loaded, or that it is still loading or will not load
 */
/** A photo to draw: still loading, not to be had, or its object URL. */
export type DocumentImage =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; src: string };

export const useDocumentImage = (
  structureId: string,
  document: StructureDocument,
  enabled: boolean,
  size: 'thumbnail' | 'full',
): DocumentImage => {
  const photo = isPhoto(document);
  const file = useQuery({
    queryKey: ['document-file', structureId, document.id, size],
    queryFn: () =>
      size === 'thumbnail'
        ? API.structureSearch.getDocumentThumbnail(structureId, document.id)
        : API.structureSearch.getDocumentFile(structureId, document.id),
    enabled: enabled && photo,
    staleTime: Infinity,
    gcTime: 5 * 60_000,
    retry: false,
  });
  const [url, setUrl] = useState<string | null>(null);
  const blob = file.data;

  useEffect(() => {
    // The type the server sent decides, not the name: only an image is drawn.
    if (!blob?.type.startsWith('image/')) return undefined;
    const created = URL.createObjectURL(blob);
    setUrl(created);
    return () => {
      URL.revokeObjectURL(created);
      setUrl(null);
    };
  }, [blob]);

  if (!photo || file.isError || (blob && !blob.type.startsWith('image/'))) {
    return { status: 'failed' };
  }
  return url ? { status: 'ready', src: url } : { status: 'loading' };
};
