import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import RoadNameCombo from './index';

import { PickFieldsContext } from '@/components/core/PickFields/context';
import { usePickFields } from '@/components/core/PickFields/usePickFields';
import API from '@/services/APIs';

vi.mock('@/services/APIs', () => ({ default: { road: { getRoadNames: vi.fn() } } }));

const getRoadNames = vi.mocked(API.road.getRoadNames);

const Harness = ({ onChange }: { onChange: (name: string) => void }) => {
  const [value, setValue] = useState('');
  return (
    <RoadNameCombo
      id="road-name"
      value={value}
      onChange={(name) => {
        setValue(name);
        onChange(name);
      }}
    />
  );
};

const renderCombo = (onChange = vi.fn()) => {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Harness onChange={onChange} />
    </QueryClientProvider>,
  );
  return onChange;
};

describe('RoadNameCombo', () => {
  beforeEach(() => {
    getRoadNames.mockReset();
  });

  it('lists LRMOPS road names for the text typed, and filters on the one picked', async () => {
    getRoadNames.mockResolvedValue(['BIG CREEK FSR', 'BIG CROW RD'] as never);
    const onChange = renderCombo();

    await userEvent.type(screen.getByRole('combobox'), 'big c');

    const option = await screen.findByRole('option', { name: 'Big Crow RD' });
    expect(getRoadNames).toHaveBeenLastCalledWith('big c');
    await userEvent.click(option);

    expect(onChange).toHaveBeenLastCalledWith('BIG CROW RD');
    expect(screen.getByRole('combobox')).toHaveValue('Big Crow RD');
  });

  it('does not ask for fewer than three characters', async () => {
    renderCombo();

    await userEvent.type(screen.getByRole('combobox'), 'bi');
    await new Promise((resolve) => setTimeout(resolve, 400));

    expect(getRoadNames).not.toHaveBeenCalled();
  });

  it('says so beside the field when LRMOPS cannot be reached', async () => {
    getRoadNames.mockRejectedValue({ status: 503 });
    renderCombo();

    await userEvent.type(screen.getByRole('combobox'), 'big');

    await waitFor(() =>
      expect(screen.getByText('Road lookup is unavailable right now')).toBeInTheDocument(),
    );
  });

  it('shows a line that cannot be picked when no road matches, and says it aloud', async () => {
    getRoadNames.mockResolvedValue([] as never);
    const onChange = renderCombo();

    await userEvent.type(screen.getByRole('combobox'), 'zzz');

    const line = await screen.findByRole('option', {
      name: 'No roads found. Check the spelling and try again',
    });
    // Carbon disables it: it cannot be picked.
    expect(line).toHaveAttribute('disabled');
    // The live region, for a screen reader: the line itself is not reached by typing.
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe(
      'No roads found. Check the spelling and try again',
    );
    await userEvent.click(line);
    expect(onChange).not.toHaveBeenCalledWith(expect.stringMatching(/./));
  });

  it('keeps text typed and not picked, and asks for a road once the field is left', async () => {
    getRoadNames.mockResolvedValue(['BIG CREEK FSR'] as never);
    renderCombo();
    const field = screen.getByRole('combobox');

    await userEvent.type(field, 'big cr');
    expect(screen.queryByText('Select a road from the list')).toBeNull();
    await userEvent.tab();

    expect(field).toHaveValue('big cr');
    expect(await screen.findByText('Select a road from the list')).toBeInTheDocument();

    // Picked: the error goes.
    await userEvent.click(field);
    await userEvent.click(await screen.findByRole('option', { name: 'Big Creek FSR' }));
    expect(screen.queryByText('Select a road from the list')).toBeNull();
  });

  it("refuses its form's search while it holds unpicked text, and empties on Clear all", async () => {
    getRoadNames.mockResolvedValue(['BIG CREEK FSR'] as never);
    const searched = vi.fn();
    const Form = () => {
      const picks = usePickFields();
      const [value, setValue] = useState('');
      return (
        <PickFieldsContext.Provider value={picks.value}>
          <RoadNameCombo id="road-name" value={value} onChange={setValue} />
          <button type="button" onClick={() => picks.check() && searched()}>
            Search
          </button>
          <button type="button" onClick={picks.reset}>
            Clear all
          </button>
        </PickFieldsContext.Provider>
      );
    };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Form />
      </QueryClientProvider>,
    );

    await userEvent.type(screen.getByRole('combobox'), 'big cr');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(searched).not.toHaveBeenCalled();
    expect(await screen.findByText('Select a road from the list')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.getByRole('combobox')).toHaveValue('');
    expect(screen.queryByText('Select a road from the list')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(searched).toHaveBeenCalledOnce();
  });
});
