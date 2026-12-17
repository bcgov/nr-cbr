import { describe, expect, it, vi } from 'vitest';

import { claimPanel, keepOpenPanel, releasePanel } from './onePanel';

const panel = (busy = false) => ({
  requestClose: vi.fn(),
  busy: () => busy,
  show: vi.fn(),
});

describe('one side panel at a time', () => {
  it('shows the first straight away, and asks it to close for a second, which shows once it has', () => {
    const first = panel();
    const second = panel();

    claimPanel(first);
    expect(first.show).toHaveBeenCalled();

    claimPanel(second);
    expect(second.show).not.toHaveBeenCalled();
    expect(first.requestClose).toHaveBeenCalled();

    releasePanel(first);
    expect(second.show).toHaveBeenCalled();
    releasePanel(second);
  });

  it('withdraws the waiting panel when the open one keeps editing', () => {
    const first = panel();
    const second = panel();
    claimPanel(first);
    claimPanel(second);

    keepOpenPanel();

    expect(second.requestClose).toHaveBeenCalled();
    // Its owner closes it; the first stays the open one.
    releasePanel(second);
    const third = panel();
    claimPanel(third);
    expect(third.show).not.toHaveBeenCalled();
    expect(first.requestClose).toHaveBeenCalledTimes(2);
    keepOpenPanel();
    releasePanel(third);
    releasePanel(first);
  });

  it('does not open one in place of a panel that is saving', () => {
    const saving = panel(true);
    const next = panel();
    claimPanel(saving);
    claimPanel(next);

    expect(saving.requestClose).not.toHaveBeenCalled();
    expect(next.requestClose).toHaveBeenCalled();
    expect(next.show).not.toHaveBeenCalled();
    releasePanel(next);
    releasePanel(saving);
  });
});
