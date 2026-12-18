import { Button, Theme } from '@carbon/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

// The app's real stylesheet: what is under test is the override in _overrides.scss.
import '@/styles/index.scss';

const LIGHT_BLUE = 'rgb(235, 242, 252)';

const hovered = async (theme: 'white' | 'g100') => {
  render(
    <Theme theme={theme}>
      <Button kind="tertiary">Cancel</Button>
      <Button kind="secondary">Elsewhere</Button>
    </Theme>,
  );
  const button = screen.getByRole('button', { name: 'Cancel' });
  const resting = getComputedStyle(button).color;
  await userEvent.hover(button);
  return { style: getComputedStyle(button), resting };
};

describe('tertiary buttons', () => {
  it('fill light blue on hover, keeping the blue border and label', async () => {
    const { style, resting } = await hovered('white');

    // Carbon animates the colours for 70ms.
    await vi.waitFor(() => expect(style.backgroundColor).toBe(LIGHT_BLUE));
    expect(style.color).toBe(resting);
    expect(style.borderColor).toBe(resting);
  });

  it("keep Carbon's hover in the dark theme", async () => {
    const { style } = await hovered('g100');

    // Carbon's solid fill, once its 70ms transition has run.
    await vi.waitFor(() => expect(style.backgroundColor).not.toBe('rgba(0, 0, 0, 0)'));
    expect(style.backgroundColor).not.toBe(LIGHT_BLUE);
  });
});
