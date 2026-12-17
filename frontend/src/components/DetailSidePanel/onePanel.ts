/**
 * One side panel at a time. A panel asked to open while another is open waits, hidden, and asks the
 * open one to close: that one closes straight away, or first asks about its unsaved changes. Once it
 * has closed, the waiting one shows; if the user keeps editing instead, the waiting one is withdrawn.
 *
 * <p>Module state rather than context: the panels are portalled to the body from anywhere on the
 * page, and only one page shows at a time.
 */

type Panel = {
  /** Asks this panel's owner to close it; the owner may ask about unsaved changes first. */
  requestClose: () => void;
  /** While saving, the panel cannot close. */
  busy: () => boolean;
  /** Shows this panel, its turn come. */
  show: () => void;
};

let active: Panel | null = null;
let waiting: Panel | null = null;

/** Withdraws the waiting panel: its owner is asked to close it, as from its own close button. */
const withdrawWaiting = () => {
  const withdrawn = waiting;
  waiting = null;
  withdrawn?.requestClose();
};

/** A panel asks to open: it shows now when no other is open, or waits its turn. */
export const claimPanel = (panel: Panel) => {
  if (!active) {
    active = panel;
    panel.show();
    return;
  }
  if (waiting && waiting !== panel) withdrawWaiting();
  waiting = panel;
  if (active.busy()) {
    withdrawWaiting();
    return;
  }
  active.requestClose();
};

/** A panel has closed, or stopped waiting: the waiting one, if any, takes its place. */
export const releasePanel = (panel: Panel) => {
  if (waiting === panel) {
    waiting = null;
    return;
  }
  if (active !== panel) return;
  active = waiting;
  waiting = null;
  active?.show();
};

/**
 * "Keep editing", from an open panel's unsaved-changes question: the panel that was waiting for it
 * to close does not open. Nothing happens when none is waiting.
 */
export const keepOpenPanel = () => {
  if (waiting) withdrawWaiting();
};
