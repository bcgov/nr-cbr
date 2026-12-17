import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** A header action that can move into the ⋯. Save inspection never moves. */
export type MovableAction = 'report' | 'photos' | 'cancel';

/**
 * The order they move in, first to go first: the design's priority is Save inspection > Cancel >
 * View photos > View report, so View report goes first and Cancel last.
 */
const MOVE_ORDER: readonly MovableAction[] = ['report', 'photos', 'cancel'];

/** The least room the title keeps beside the actions before another one moves into the ⋯. */
const TITLE_MIN_REM = 20;
/** The ⋯ button, sm: 2rem square. */
const MENU_REM = 2;

type Options = {
  /** The movable actions on the page now; one not offered (Cancel when read only) is skipped. */
  present: readonly MovableAction[];
  /** In the ⋯ whatever the width: View report while the photo panel is open. */
  forced: readonly MovableAction[];
  /** Save inspection, which stays in the header, when it is offered. */
  saveRef: RefObject<HTMLElement | null>;
  /** Whether the ⋯ is there even with nothing moved into it (Delete inspection). */
  menuAlways: boolean;
};

/**
 * The inspection header keeps its actions on one row beside the title, which wraps in its own
 * space. When the row is too narrow for both — the side nav and a side panel open, say — actions
 * move into the ⋯ by priority until the title keeps {@link TITLE_MIN_REM}.
 *
 * Each action's width is read while it is in the header and remembered, so the row can tell when
 * there is room to bring one back. Place `anchorRef` on a hidden element among the actions.
 */
export const useHeaderOverflow = ({ present, forced, saveRef, menuAlways }: Options) => {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const actionRefs = {
    report: useRef<HTMLButtonElement>(null),
    photos: useRef<HTMLButtonElement>(null),
    cancel: useRef<HTMLButtonElement>(null),
  };
  const widths = useRef<Partial<Record<MovableAction, number>>>({});
  const [moved, setMoved] = useState<ReadonlySet<MovableAction>>(() => new Set(forced));

  const presentKey = present.join();
  const forcedKey = forced.join();

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const row = anchor?.closest<HTMLElement>('.title-row');
    const actions = anchor?.closest<HTMLElement>('.title-actions');
    if (!row || !actions) return undefined;

    const onPage = new Set(presentKey ? (presentKey.split(',') as MovableAction[]) : []);
    const alwaysMoved = new Set(forcedKey ? (forcedKey.split(',') as MovableAction[]) : []);

    const compute = () => {
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const rowGap = Number.parseFloat(getComputedStyle(row).columnGap) || 0;
      const gap = Number.parseFloat(getComputedStyle(actions).columnGap) || 0;

      for (const action of MOVE_ORDER) {
        const width = actionRefs[action].current?.offsetWidth;
        if (width) widths.current[action] = width;
      }
      const save = saveRef.current?.offsetWidth ?? 0;
      const room = row.clientWidth - rowGap - TITLE_MIN_REM * rem;

      // An action not measured yet counts as 0 wide: it shows, is measured, and the row looks again.
      const needed = (out: ReadonlySet<MovableAction>) => {
        const items = MOVE_ORDER.filter((action) => onPage.has(action) && !out.has(action)).map(
          (action) => widths.current[action] ?? 0,
        );
        if (save) items.push(save);
        if (out.size > 0 || menuAlways) items.push(MENU_REM * rem);
        return items.reduce((sum, width) => sum + width, 0) + gap * Math.max(items.length - 1, 0);
      };

      const next = new Set([...alwaysMoved].filter((action) => onPage.has(action)));
      for (const action of MOVE_ORDER) {
        if (needed(next) <= room) break;
        if (onPage.has(action)) next.add(action);
      }

      setMoved((current) =>
        current.size === next.size && [...next].every((action) => current.has(action))
          ? current
          : next,
      );
    };

    compute();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => compute());
    observer.observe(row);
    observer.observe(actions);
    return () => observer.disconnect();
    // The action refs are stable; the keys stand for `present` and `forced`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presentKey, forcedKey, menuAlways, saveRef]);

  return { anchorRef, actionRefs, moved };
};
