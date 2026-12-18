import { Button } from '@carbon/react';

import type { FC, ReactNode } from 'react';

type Props = {
  /** Files from before the current superstructure, hidden. */
  hidden: number;
  /** Whose files these would be, for "added to this inspection". */
  where: 'inspection' | 'structure';
  onShowHidden: () => void;
  /** Add files, for a user who may add them; nothing otherwise. */
  addButton: ReactNode;
};

/**
 * The empty-state pictogram: a document under a magnifier, drawn here as the design asks for a
 * custom one — 48px, thin lines in the interactive colour. The Repairs and Monitoring tables'
 * "no results" empty states use it too.
 */
export const FilesPictogram: FC<{ className?: string }> = ({
  className = 'documents-empty__pictogram',
}) => (
  <svg
    className={className}
    width="48"
    height="48"
    viewBox="0 0 48 48"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M30 26V12l-7-7H8v34h14" />
    <path d="M23 5v7h7" />
    <path d="M12 18h8M12 24h6" />
    <circle cx="31" cy="35" r="7" />
    <path d="M36 40l6 6" strokeLinecap="round" />
  </svg>
);

/**
 * In place of the table and its toolbar when there is nothing to show: no current files (some
 * hidden from before the superstructure — Show hidden files brings the table back with them), or
 * no files at all.
 */
const EmptyFiles: FC<Props> = ({ hidden, where, onShowHidden, addButton }) => {
  const someHidden = hidden > 0;
  const files = hidden === 1 ? '1 file' : `${hidden} files`;
  const verb = hidden === 1 ? 'is' : 'are';
  const text = someHidden
    ? `${files} from before the superstructure was installed ${verb} hidden.`
    : `Photos and documents added to this ${where} show here.`;
  return (
    <div className="documents-empty" data-testid="structure-documents-empty">
      <FilesPictogram />
      <h3 className="documents-empty__title">{someHidden ? 'No current files' : 'No files yet'}</h3>
      <p className="documents-empty__text">{text}</p>
      <div className="documents-empty__actions">
        {someHidden && (
          <Button kind="ghost" size="md" onClick={onShowHidden} data-testid="documents-show-hidden">
            Show hidden files
          </Button>
        )}
        {addButton}
      </div>
    </div>
  );
};

export default EmptyFiles;
