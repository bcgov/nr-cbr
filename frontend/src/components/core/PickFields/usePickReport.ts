import { useLayoutEffect, useState, type FocusEvent } from 'react';

import { usePickFieldsContext } from './context';

/**
 * A lookup field's side of `PickFieldsContext`: tells the form whether the field holds typed text
 * that is not a pick, and says when to show "Select … from the list" — once the field is left, or
 * once the form refuses to run because of it.
 *
 * <p>`onBlur` goes on a wrapper round the field: it counts as left only when focus goes outside
 * it, not to the field's own toggle button.
 */
export const usePickReport = (id: string, unpicked: boolean) => {
  const form = usePickFieldsContext();
  const [left, setLeft] = useState(false);
  const report = form?.report;
  // A layout effect, so the form knows in the same commit as the keystroke: a quick Search after
  // typing must not slip past it.
  useLayoutEffect(() => {
    report?.(id, unpicked);
    return () => report?.(id, false);
  }, [report, id, unpicked]);
  return {
    showUnpicked: unpicked && (left || (form?.attempted ?? false)),
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setLeft(true);
    },
  };
};
