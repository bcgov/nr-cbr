import type { ReactNode } from 'react';

/**
 * A required field's label with its red asterisk first — "* Photo view" — as the Documents and
 * photos design has it. The rest of the app still puts it after (`requiredLabel`); one wrapper
 * span, as Carbon lays some labels out as flex and a bare asterisk would leave the baseline.
 */
export const requiredFirst = (label: ReactNode, required = false): ReactNode =>
  required ? (
    <span>
      <span className="required-asterisk" aria-hidden="true">
        *{' '}
      </span>
      {label}
    </span>
  ) : (
    label
  );
