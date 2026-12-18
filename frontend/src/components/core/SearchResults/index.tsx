import { InlineNotification } from '@carbon/react';
import { useId, useLayoutEffect, useRef, type FC, type ReactNode } from 'react';

import { FilesPictogram } from '@/pages/StructureDetail/documents/EmptyFiles';

import type { ResultsNoticeValue } from './messages';

import './searchResults.scss';

/**
 * The results, full width: out to the edges of the page's content area, past its padding, so the
 * table has no side margins.
 */
export const SearchResultsFrame: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="search-results">{children}</div>
);

/**
 * In place of the table when a search finds nothing or fails: a grey area from the filters to the
 * bottom of the page, the 48px pictogram, a title and a message. No toolbar, header or pagination.
 * A failed search is announced (`role="alert"`).
 */
export const SearchEmptyState: FC<{
  title: string;
  message: string;
  error?: boolean;
  testId: string;
}> = ({ title, message, error = false, testId }) => {
  const area = useRef<HTMLElement>(null);
  const titleId = useId();
  // Down to the bottom of the window from wherever it starts; never shorter than its content.
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return undefined;
    const fill = () => {
      const top = element.getBoundingClientRect().top + window.scrollY;
      element.style.minBlockSize = `max(20rem, ${Math.max(0, window.innerHeight - top)}px)`;
    };
    fill();
    window.addEventListener('resize', fill);
    return () => window.removeEventListener('resize', fill);
  }, []);
  return (
    <section
      ref={area}
      className="search-empty"
      role={error ? 'alert' : undefined}
      aria-labelledby={titleId}
      data-testid={testId}
    >
      <FilesPictogram className="search-empty__pictogram" />
      <h2 id={titleId} className="search-empty__title">
        {title}
      </h2>
      <p className="search-empty__text">{message}</p>
    </section>
  );
};

/**
 * Feedback after an action on the results — a delete — at the top of the results, with a close
 * button and no timeout. A failure is announced (`role="alert"`): Carbon's default `status` is not
 * read while focus is on the row.
 */
export const ResultsNotice: FC<{
  notice: ResultsNoticeValue | null;
  onClose: () => void;
  testId: string;
}> = ({ notice, onClose, testId }) =>
  notice && (
    <InlineNotification
      kind={notice.kind}
      lowContrast
      role={notice.kind === 'error' ? 'alert' : 'status'}
      title={notice.title}
      subtitle={notice.subtitle}
      onClose={() => {
        onClose();
        return true;
      }}
      className="search-results__notice"
      data-testid={testId}
    />
  );
