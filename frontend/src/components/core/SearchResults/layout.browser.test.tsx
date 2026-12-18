import { Column, Grid } from '@carbon/react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { SearchEmptyState, SearchResultsFrame } from './index';

// The app's real stylesheet: the bleed is measured against the page grid's own padding.
import '@/styles/index.scss';

const showInPage = (children: React.ReactNode) =>
  render(
    <Grid fullWidth className="default-grid" data-testid="page">
      <Column sm={4} md={8} lg={16}>
        <div data-testid="content" />
        <SearchResultsFrame>{children}</SearchResultsFrame>
      </Column>
    </Grid>,
  );

beforeEach(async () => {
  await page.viewport(1400, 900);
});

describe('the search results frame', () => {
  it('reaches the page edges, past the grid padding, on either side', () => {
    showInPage(<div data-testid="table" />);

    const pageBox = screen.getByTestId('page').getBoundingClientRect();
    const table = screen.getByTestId('table').getBoundingClientRect();
    const content = screen.getByTestId('content').getBoundingClientRect();

    expect(Math.round(table.left)).toBe(Math.round(pageBox.left));
    expect(Math.round(table.right)).toBe(Math.round(pageBox.right));
    // The content beside it keeps the padding.
    expect(Math.round(content.left - pageBox.left)).toBe(32);
  });

  it('fills the grey empty state down to the bottom of the window', () => {
    showInPage(
      <SearchEmptyState title="No results found" message="Nothing matched." testId="empty" />,
    );

    const empty = screen.getByTestId('empty').getBoundingClientRect();
    expect(Math.round(empty.bottom)).toBeGreaterThanOrEqual(window.innerHeight - 1);
  });
});
