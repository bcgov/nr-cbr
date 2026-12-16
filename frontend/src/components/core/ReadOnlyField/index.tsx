import type { FC, ReactNode } from 'react';

import './index.scss';

const DASH = '—';

type Props = {
  label: string;
  /** The value as the user should read it — a decoded description, not a stored code. */
  value: ReactNode;
  /**
   * Shown when there is no value, in place of the em dash — for a field that deserves an
   * explanation ("Not chosen"). The dash itself is read as "No value" by a screen reader.
   */
  emptyText?: string;
};

/**
 * One label-and-value pair, for a field the user may look at but not change.
 *
 * <p>The shape of a record's tombstone values: a small secondary-coloured label above the
 * value in body text. Deliberately <b>not</b> a disabled input — a greyed-out box invites a click
 * that does nothing, takes a tab stop for no reason, and sizes itself to the field it would have
 * been rather than to the value it holds.
 *
 * <p>An empty value reads as an em dash rather than as nothing at all, so a field with no answer
 * is visibly a field with no answer instead of a rendering fault.
 */
const ReadOnlyField: FC<Props> = ({ label, value, emptyText = DASH }) => {
  const empty = value === null || value === undefined || value === '';
  let shown: ReactNode = value;
  if (empty) {
    // Without words, a screen reader says "em dash" or nothing at all.
    shown =
      emptyText === DASH ? (
        <>
          <span aria-hidden="true">{DASH}</span>
          <span className="cds--visually-hidden">No value</span>
        </>
      ) : (
        emptyText
      );
  }
  return (
    <div className="read-only-field">
      <span className="read-only-field__label">{label}</span>
      <span className="read-only-field__value">{shown}</span>
    </div>
  );
};

export default ReadOnlyField;
