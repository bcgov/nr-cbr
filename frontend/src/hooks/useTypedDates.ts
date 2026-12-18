import { useLayoutEffect, useRef } from 'react';

/**
 * Keeps what the user typed in a date box that the calendar could not read.
 *
 * <p>flatpickr, behind Carbon's DatePicker, re-reads the box when it is left and empties it if the
 * text is not a date — `2026-1` in a `yyyy/mm` box simply disappears, and the search then runs
 * without the filter the user meant, with nothing on screen to say so. This puts the text back and
 * keeps it as the field's value, so the form's own check refuses it with its message beside the box,
 * where it can be corrected rather than retyped.
 *
 * <ul>
 *   <li>`typed` — every keystroke, so the text is known when the calendar throws it away.
 *   <li>`verdict` — the calendar's onChange: the picked date's text, or, when it could read nothing,
 *       what was typed (empty if the box was emptied on purpose).
 *   <li>`left` — the box's blur, which runs after flatpickr has re-read it. flatpickr reports a
 *       change only when its date changes, so text it never accepted is wiped without one: this is
 *       where that is caught.
 * </ul>
 *
 * <p>`values` are the fields' current values by box id. Text the calendar never accepted is not
 * in its state, so a reset to empty (Clear all) would otherwise leave it showing: a box whose value
 * goes to empty while it still holds typed text is emptied too.
 */
export const useTypedDates = (values: Record<string, string>) => {
  const typed = useRef<Record<string, string>>({});

  useLayoutEffect(() => {
    for (const [id, value] of Object.entries(values)) {
      if (value === '' && typed.current[id]) {
        typed.current[id] = '';
        const input = document.getElementById(id);
        if (input instanceof HTMLInputElement) input.value = '';
      }
    }
  });

  /** Puts typed text back in a box the calendar has emptied; empty if nothing was typed. */
  const restore = (id: string): string => {
    const text = typed.current[id] ?? '';
    if (text.trim() === '') return '';
    const input = document.getElementById(id);
    if (input instanceof HTMLInputElement) input.value = text;
    return text;
  };

  return {
    typed: (id: string, text: string) => {
      typed.current[id] = text;
    },
    verdict: (id: string, date: Date | undefined, write: (date: Date) => string): string => {
      if (date) {
        const text = write(date);
        typed.current[id] = text;
        return text;
      }
      return restore(id);
    },
    left: (input: HTMLInputElement): string => {
      if (input.value !== '') {
        typed.current[input.id] = input.value;
        return input.value;
      }
      return restore(input.id);
    },
  };
};
