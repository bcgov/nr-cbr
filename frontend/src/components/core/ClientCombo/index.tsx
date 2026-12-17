import { ComboBox, Loading } from '@carbon/react';
import { useLayoutEffect, useRef, useState, type FC, type ReactNode } from 'react';

import type { ClientScope } from '@/services/client.service';
import type { ClientSuggestion } from '@/types/client';

import { usePickFieldsContext } from '@/components/core/PickFields/context';
import { useClientSearch } from '@/hooks/useClientSearch';
import { MIN_CLIENT_TERM_LENGTH, clientLabel } from '@/utils/clientSearch';

import './clientCombo.scss';

type Props = {
  id: string;
  titleText: ReactNode;
  /**
   * The label of the currently-picked suggestion, or `''` when nothing is picked.
   *
   * <p>Owned by the caller rather than held here: Carbon needs a selected *item* to render a
   * label, and the picked suggestion is rarely still in the list by the time it matters — the term
   * has usually moved on.
   */
  selectedLabel: string;
  /** A suggestion was picked, or the selection was cleared. */
  onSelect: (client: ClientSuggestion | null) => void;
  /**
   * The raw text in the field, on every keystroke.
   *
   * <p>Only a *pick* yields a client number, so text that matches no suggestion would otherwise be
   * dropped on the floor. The caller uses this to keep searching on the name instead.
   */
  onTermChange: (term: string) => void;
  disabled?: boolean;
  /** Which clients this field may offer. Defaults to the site maintainers. */
  scope?: ClientScope;
  /** Overrides the default helper text where a screen means something narrower by "client". */
  helperText?: string;
  /** The same, for the placeholder — "maintainer" is wrong anywhere but the site form. */
  placeholder?: string;
  /** Marks the field in error, with the message shown beneath it in place of the helper text. */
  invalid?: boolean;
  invalidText?: string;
  /** Carbon's field size; the search forms use sm. */
  size?: 'sm' | 'md' | 'lg';
  /**
   * Whether text typed and not picked is an error ("Select a maintainer from the list"). Off only
   * where a typed name still searches — Site search.
   */
  requirePick?: boolean;
};

export const NO_MAINTAINERS = 'No maintainers found. Check the spelling and try again';
export const PICK_A_MAINTAINER = 'Select a maintainer from the list';

/** The one line the list shows when nothing matches: there, but not a choice. */
type NoMatch = { noMatch: true; disabled: true };
const NO_MATCH: NoMatch = { noMatch: true, disabled: true };
type Item = ClientSuggestion | NoMatch;
const isNoMatch = (item: unknown): item is NoMatch =>
  typeof item === 'object' && item !== null && 'noMatch' in item;

/**
 * Type-ahead picker for a Forest Client, replacing the legacy search-form-in-a-popup.
 *
 * <p>The lookup it replaces opened a second window, asked the user to choose which of six fields to
 * search, submit, and then click a row — to fill in two text boxes. One term searches client name,
 * division name, city and client number together here.
 *
 * <p>Each suggestion is a client *location*, because that is what a site records; see
 * {@link clientLabel} for how the two are told apart on screen.
 *
 * <p>Text typed and not picked stays in the box. Where a pick is required it shows "Select a
 * maintainer from the list" once the field is left, or once the form refuses to run because of it
 * (`PickFieldsContext`), until a maintainer is picked or the text cleared. Remounted on the form's
 * Clear all.
 */
const ClientCombo: FC<Props> = (props) => {
  const form = usePickFieldsContext();
  return <ClientComboField key={form?.resetToken ?? 0} {...props} />;
};

const ClientComboField: FC<Props> = ({
  id,
  titleText,
  selectedLabel,
  onSelect,
  onTermChange,
  disabled,
  scope = 'MAINTAINERS',
  helperText,
  placeholder,
  invalid,
  invalidText,
  size,
  requirePick = true,
}) => {
  const form = usePickFieldsContext();
  const [term, setTerm] = useState(selectedLabel);
  const [left, setLeft] = useState(false);

  /**
   * The label of the suggestion just picked, so the input change Carbon fires on a pick can be told
   * apart from the user typing that same text.
   *
   * <p>Carbon raises both `onChange` and `onInputChange` when an item is chosen, and does not
   * promise an order. Whichever lands first, the result is the same: if the pick is seen first this
   * ref suppresses the echo, and if the echo is seen first the pick that follows overwrites it.
   */
  const justPicked = useRef('');

  // Picking an item makes Carbon fire onInputChange with that item's own label, which would
  // otherwise send the full "CANFOR CORPORATION · Vancouver · 00001012-00" back as a search term —
  // matching nothing, and replacing a good list with an empty one the moment the user chose from it.
  const picked = term.trim() !== '' && term.trim() === selectedLabel.trim();
  const searchTerm = picked ? '' : term;
  const { data: clients = [], isFetching, isSuccess } = useClientSearch(searchTerm, scope);
  const noMatch =
    isSuccess &&
    !isFetching &&
    clients.length === 0 &&
    searchTerm.trim().length >= MIN_CLIENT_TERM_LENGTH;
  const items: Item[] = noMatch ? [NO_MATCH] : clients;

  const unpicked = requirePick && term.trim() !== '' && !picked;
  const report = form?.report;
  // A layout effect, so the form knows in the same commit as the keystroke: a quick Search after
  // typing must not slip past it.
  useLayoutEffect(() => {
    report?.(id, unpicked);
    return () => report?.(id, false);
  }, [report, id, unpicked]);
  const showUnpicked = unpicked && (left || (form?.attempted ?? false));

  return (
    // Left when focus goes outside the field — not to its own toggle button.
    <div
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setLeft(true);
      }}
    >
      <ComboBox
        autoComplete="off"
        id={id}
        data-testid={id}
        className="client-combo"
        disabled={disabled}
        size={size}
        // Without this Carbon discards text matching no suggestion the moment the field blurs —
        // including the blur that pressing Search causes. The typed name would vanish just as the
        // search that uses it ran, and the user would watch the field empty itself for no reason.
        allowCustomValue
        titleText={
          <span className="client-combo__label">
            {titleText}
            {isFetching && (
              <Loading
                small
                withOverlay={false}
                description="Searching clients"
                className="client-combo__spinner"
              />
            )}
          </span>
        }
        helperText={
          helperText ??
          `Enter at least ${MIN_CLIENT_TERM_LENGTH} characters of a name, city or client #`
        }
        placeholder={placeholder}
        // The caller's message first (a required field left empty), then the unpicked text's.
        invalid={invalid || showUnpicked}
        invalidText={invalid ? invalidText : PICK_A_MAINTAINER}
        items={items}
        itemToString={(item: Item | null) =>
          isNoMatch(item) ? NO_MAINTAINERS : item ? clientLabel(item) : ''
        }
        // A stand-in carrying only what itemToString reads, because the picked suggestion is usually
        // no longer among `items` — the term has moved on since it was chosen.
        selectedItem={selectedLabel ? ({ clientName: selectedLabel } as ClientSuggestion) : null}
        onInputChange={(value: string) => {
          const next = value ?? '';
          setTerm(next);
          if (next === justPicked.current) {
            return;
          }
          // Editing the text after a pick is no longer that pick, so the guard lapses with it.
          justPicked.current = '';
          onTermChange(next);
        }}
        onChange={({ selectedItem }: { selectedItem?: Item | string | null }) => {
          // Typed text comes back here as a string when the field is left (allowCustomValue): not a
          // pick, so the text and the term stay as they are.
          if (typeof selectedItem === 'string' || isNoMatch(selectedItem)) return;
          justPicked.current = selectedItem ? clientLabel(selectedItem) : '';
          setTerm(justPicked.current);
          onSelect(selectedItem ?? null);
        }}
      />
      {/* Said aloud when the list finds nothing: the line in the list is not reached by typing. */}
      <span className="cds--visually-hidden" aria-live="polite">
        {noMatch ? NO_MAINTAINERS : ''}
      </span>
    </div>
  );
};

export default ClientCombo;
