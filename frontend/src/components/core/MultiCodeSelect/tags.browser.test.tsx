import { Theme } from '@carbon/react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { orgUnitOptions, tagTexts, withIsNull, type MultiCodeOption } from './options';

import MultiCodeSelect from './index';

// The app's real stylesheet: the fit depends on Carbon's field and tag sizes.
import '@/styles/index.scss';

const DISTRICTS = orgUnitOptions(
  [
    ['1', 'DCR', 'Campbell River'],
    ['2', 'DOS', 'Okanagan Shuswap'],
    ['3', 'DPG', 'Prince George'],
    ['4', 'DSC', 'Sunshine Coast'],
    ['5', 'DKA', 'Thompson Rivers'],
    ['6', 'DMH', '100 Mile House'],
  ].map(([orgUnitNo, orgUnitCode, name]) => ({
    orgUnitNo,
    orgUnitCode,
    orgUnitName: `${name} Natural Resource District`,
  })),
);

let resize: (width: number) => void = () => {};

const Harness = ({
  initial,
  filterable = true,
  options = DISTRICTS,
}: {
  initial: string[];
  filterable?: boolean;
  options?: MultiCodeOption[];
}) => {
  const [selected, setSelected] = useState(initial);
  const [width, setWidth] = useState(340);
  resize = setWidth;
  return (
    <Theme theme="white">
      <div style={{ width }}>
        <MultiCodeSelect
          id="district"
          titleText="Forest district"
          placeholder="All"
          options={options}
          selected={selected}
          onChange={setSelected}
          filterable={filterable}
          size="sm"
        />
      </div>
    </Theme>
  );
};

const field = () => document.querySelector<HTMLElement>('[data-testid="district"] .cds--list-box')!;
const tags = () => [
  ...document.querySelectorAll<HTMLElement>('.multi-code-select__tags .cds--tag'),
];
const tagTextsShown = () =>
  tags().map((tag) => tag.querySelector('.cds--tag__label')?.textContent?.trim());
const more = () => screen.queryByTestId('district-more');

describe('MultiCodeSelect — the picks as tags', () => {
  it('shows a tag per pick, by its code, in a field that keeps its height', async () => {
    await page.viewport(1200, 800);
    render(<Harness initial={['1', '3']} />);

    await waitFor(() => expect(tagTextsShown()).toEqual(['DCR', 'DPG']));
    expect(Math.round(field().getBoundingClientRect().height)).toBe(32);
    // Carbon's own count tag is not shown, before focus or after it leaves.
    const countTagsShown = () =>
      [
        ...document.querySelectorAll<HTMLElement>(
          '[data-testid="district"] .cds--list-box .cds--tag',
        ),
      ].filter((tag) => getComputedStyle(tag).display !== 'none');
    expect(countTagsShown()).toHaveLength(0);
    // In and out again, as a user does.
    await userEvent.click(screen.getByRole('combobox', { name: /Forest district/ }));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(document.body, { position: { x: 5, y: 700 } });
    expect(countTagsShown()).toHaveLength(0);
    for (const tag of tags()) {
      expect(Math.round(tag.getBoundingClientRect().height)).toBe(24);
    }
  });

  it('moves tags into "n more" as the field narrows, then "n selected", and back', async () => {
    await page.viewport(1200, 800);
    render(<Harness initial={['1', '2', '3', '4', '5']} />);
    const chevron = () =>
      field().querySelector('.cds--list-box__menu-icon')!.getBoundingClientRect().left;

    await waitFor(() => expect(more()?.textContent).toMatch(/^\d more$/));
    const atFull = tags().length;
    expect(atFull).toBeGreaterThan(0);
    expect(more()).toHaveTextContent(`${5 - atFull} more`);
    // No tag is cut: the last ends before the chevron, with 8px to spare.
    const lastRight = Math.max(...tags().map((tag) => tag.getBoundingClientRect().right));
    expect(lastRight).toBeLessThanOrEqual(chevron() - 8 + 1);
    expect(Math.round(field().getBoundingClientRect().height)).toBe(32);

    act(() => resize(130));
    await waitFor(() => expect(more()).toHaveTextContent('5 selected'));
    expect(tags()).toHaveLength(0);

    act(() => resize(600));
    await waitFor(() => expect(tags().length).toBeGreaterThan(atFull));
  });

  it('removes only the tag closed, and says so by the full option', async () => {
    await page.viewport(1200, 800);
    render(<Harness initial={['1', '3']} />);

    await waitFor(() => expect(tags()).toHaveLength(2));
    const remove = await screen.findByRole('button', {
      name: 'Remove DPG - Prince George Natural Resource District',
    });
    fireEvent.click(remove);

    await waitFor(() => expect(tagTextsShown()).toEqual(['DCR']));
  });

  it("opens the list from a click on a tag's text, as from anywhere in the field", async () => {
    await page.viewport(1200, 800);
    render(<Harness initial={['3']} />);
    await waitFor(() => expect(tags()).toHaveLength(1));

    // A real click on the field, right where the tag's text is: the tag must let it through.
    const input = screen.getByRole('combobox', { name: /Forest district/ });
    const label = tags()[0].querySelector('.cds--tag__label')!.getBoundingClientRect();
    const box = input.getBoundingClientRect();
    await userEvent.click(input, {
      position: {
        x: label.left + label.width / 2 - box.left,
        y: label.top + label.height / 2 - box.top,
      },
    });

    expect(await screen.findByRole('listbox')).toBeInTheDocument();
  });

  it('opens the list from "n more", picks first and in name order', async () => {
    await page.viewport(1200, 800);
    render(<Harness initial={['5', '1', '2', '3', '4']} />);
    act(() => resize(200));
    await waitFor(() => expect(more()).toBeInTheDocument());

    fireEvent.click(more()!);

    const list = await screen.findByRole('listbox');
    const names = within(list)
      .getAllByRole('option')
      .map((option) => option.textContent?.trim());
    expect(names).toEqual([
      'DCR - Campbell River Natural Resource District',
      'DOS - Okanagan Shuswap Natural Resource District',
      'DPG - Prince George Natural Resource District',
      'DSC - Sunshine Coast Natural Resource District',
      'DKA - Thompson Rivers Natural Resource District',
      'DMH - 100 Mile House Natural Resource District',
    ]);
  });

  it('leaves room for the filter text while the list is open, and keeps its order as ticks change', async () => {
    await page.viewport(1200, 800);
    render(<Harness initial={['1', '3']} />);
    await waitFor(() => expect(tags()).toHaveLength(2));
    act(() => resize(240));
    await waitFor(() => expect(tags()).toHaveLength(2));

    const input = screen.getByRole('combobox', { name: /Forest district/ });
    fireEvent.click(input);
    const list = await screen.findByRole('listbox');

    // 80px kept for typing: a tag moves into "n more".
    await waitFor(() => expect(tags().length).toBeLessThan(2));
    expect(more()).toBeInTheDocument();

    const order = () =>
      within(list)
        .getAllByRole('option')
        .map((option) => option.textContent?.trim());
    const before = order();
    fireEvent.click(within(list).getByText('DSC - Sunshine Coast Natural Resource District'));
    // Ticked while open: nothing jumps.
    expect(order()).toEqual(before);
  });

  it('tells a screen reader what is picked: up to three by name, or how many', async () => {
    await page.viewport(1200, 800);
    const { unmount } = render(<Harness initial={['1', '3']} />);
    const input = screen.getByRole('combobox', { name: /Forest district/ });
    expect(input).toHaveAccessibleDescription(
      'Selected: DCR - Campbell River Natural Resource District, DPG - Prince George Natural Resource District',
    );
    unmount();

    render(<Harness initial={['1', '2', '3', '4']} />);
    expect(screen.getByRole('combobox', { name: /Forest district/ })).toHaveAccessibleDescription(
      '4 selected',
    );
  });

  it('carries the full option on the tag: its title on hover, the close button on focus', async () => {
    await page.viewport(1200, 800);
    render(<Harness initial={['3']} />);
    await waitFor(() => expect(tags()).toHaveLength(1));

    expect(tags()[0].querySelector('.cds--tag__label')).toHaveAttribute(
      'title',
      'DPG - Prince George Natural Resource District',
    );
    expect(within(tags()[0]).getByRole('button')).toHaveAccessibleName(
      'Remove DPG - Prince George Natural Resource District',
    );
  });

  it('works the same on the plain, unfilterable list', async () => {
    await page.viewport(1200, 800);
    render(<Harness initial={['1', '3']} filterable={false} />);

    await waitFor(() => expect(tagTextsShown()).toEqual(['DCR', 'DPG']));
    // Carbon's own text for the picks gives way to the tags.
    expect(field().querySelector('.cds--list-box__label')?.textContent ?? '').toBe('');
  });
});

describe('tag texts', () => {
  it('uses the code, or the text without the ending every option shares', () => {
    const plain: MultiCodeOption[] = [
      { value: 'a', text: 'Campbell River Natural Resource District' },
      { value: 'b', text: 'Prince George Natural Resource District' },
    ];
    expect([...tagTexts(plain).values()]).toEqual(['Campbell River', 'Prince George']);
    // Coded options show the code; one without ("Is null") its full text.
    const coded = tagTexts(withIsNull(DISTRICTS));
    expect(coded.get('1')).toBe('DCR');
    expect(coded.get('NONE')).toBe('Is null');
  });
});
