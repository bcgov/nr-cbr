import { Table, TableBody, TableHead, TableRow } from '@carbon/react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import SortableHeader, { ResetSort } from './index';

import type { SortOrder } from '@/utils/headerSort';

type Column = 'SITE' | 'ROAD' | 'KM';
const DEFAULT: SortOrder<Column> = [{ column: 'SITE', direction: 'ASC' }];
const LABELS: Record<Column, string> = { SITE: 'Site #', ROAD: 'Road', KM: 'KM' };

const Harness = () => {
  const [sort, setSort] = useState<SortOrder<Column>>([]);
  return (
    <>
      <ResetSort sort={sort} onSortChange={setSort} data-testid="reset" />
      <Table>
        <TableHead>
          <TableRow>
            {(Object.keys(LABELS) as Column[]).map((column) => (
              <SortableHeader
                key={column}
                column={column}
                sort={sort}
                onSortChange={setSort}
                defaultSort={DEFAULT}
                data-testid={`sort-${column}`}
              >
                {LABELS[column]}
              </SortableHeader>
            ))}
          </TableRow>
        </TableHead>
        <TableBody />
      </Table>
    </>
  );
};

const header = (column: Column) => screen.getByTestId(`sort-${column}`).closest('th')!;
const priority = (column: Column) =>
  header(column).querySelector('.sortable-header__priority')?.textContent ?? null;

describe('SortableHeader with a visible default', () => {
  it('shows the default ascending, without a number or Reset sort', () => {
    render(<Harness />);

    expect(header('SITE')).toHaveAttribute('aria-sort', 'ascending');
    expect(header('ROAD')).toHaveAttribute('aria-sort', 'none');
    expect(priority('SITE')).toBeNull();
    expect(screen.queryByTestId('reset')).toBeNull();
  });

  it('replaces the default on the first click, then adds, numbering the order', () => {
    render(<Harness />);

    fireEvent.click(screen.getByTestId('sort-ROAD'));
    expect(header('ROAD')).toHaveAttribute('aria-sort', 'ascending');
    expect(header('SITE')).toHaveAttribute('aria-sort', 'none');
    // One column sorted: no number.
    expect(priority('ROAD')).toBeNull();

    fireEvent.click(screen.getByTestId('sort-KM'));
    expect(priority('ROAD')).toBe('1');
    expect(priority('KM')).toBe('2');
    // A screen reader hears the place as before.
    expect(within(header('KM')).getByText(', sort 2 of 2')).toHaveClass('cds--visually-hidden');
  });

  it('offers Reset sort while the order differs from the default, and goes back to it', () => {
    render(<Harness />);

    fireEvent.click(screen.getByTestId('sort-SITE'));
    expect(header('SITE')).toHaveAttribute('aria-sort', 'descending');
    const reset = screen.getByTestId('reset');
    expect(reset).toHaveTextContent('Reset sort');

    fireEvent.click(reset);
    expect(header('SITE')).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.queryByTestId('reset')).toBeNull();
    // Back in the default order: the next click replaces again.
    fireEvent.click(screen.getByTestId('sort-KM'));
    expect(header('SITE')).toHaveAttribute('aria-sort', 'none');
  });
});
