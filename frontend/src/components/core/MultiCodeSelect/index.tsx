import { DismissibleTag, FilterableMultiSelect, MultiSelect } from '@carbon/react';
import {
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FC,
  type ReactNode,
} from 'react';

import { tagTexts, type MultiCodeOption } from './options';

import './multiCodeSelect.scss';

type Props = {
  id: string;
  /** The field's label, above the box — with a required asterisk where the form asks for one. */
  titleText: ReactNode;
  /** What the box reads with nothing picked — "All". Nothing picked means no filter. */
  placeholder: string;
  options: readonly MultiCodeOption[];
  /** The values picked, in any order. */
  selected: readonly string[];
  /** The values picked, in the list's order. */
  onChange: (values: string[]) => void;
  disabled?: boolean;
  /**
   * A type-to-filter box above the list — for the long lists (Forest District, Management Area,
   * BCTS Business Area). The short code lists are a plain checkbox list.
   */
  filterable?: boolean;
  /** The form's message for the picks, shown beneath the box; none when they are fine. */
  invalidText?: string;
  /** Focus left the box — for a form that shows a field's error once it has been visited. */
  onBlur?: () => void;
  /** Carbon's field size; the search forms use sm. */
  size?: 'sm' | 'md' | 'lg';
  /**
   * Why the field cannot be used yet — "Select a forest district first". It then looks disabled but
   * stays focusable (`aria-disabled`, read-only), with the reason as its helper, so a screen reader
   * reaching it hears why.
   */
  unavailable?: string;
};

/** The field's padding before the tags, and the gaps the design sets. */
const PADDING = 16;
const BEFORE_CHEVRON = 8;
const BETWEEN_TAGS = 4;
/** Room kept for the filter text while a filterable list is open. */
const TYPING_ROOM = 80;

const itemToString = (option: MultiCodeOption | null): string => option?.text ?? '';

/** An option's name: the part after its code ("Thompson Rivers…" of "DKA - Thompson Rivers…"). */
const nameOf = (option: MultiCodeOption): string =>
  option.code && option.text.startsWith(`${option.code} - `)
    ? option.text.slice(option.code.length + 3)
    : option.text;

const byName = (a: MultiCodeOption, b: MultiCodeOption) => nameOf(a).localeCompare(nameOf(b));

/**
 * The list's order when it opens: the picks first, then the rest, each in name order. Carbon calls
 * this with the picks as they were when the list opened (`top-after-reopen`), so nothing jumps
 * while the user ticks and unticks.
 */
const picksFirst = (
  items: MultiCodeOption[],
  { selectedItems }: { selectedItems: MultiCodeOption[] },
): MultiCodeOption[] => {
  const picked = new Set(selectedItems.map((item) => item.value));
  return [
    ...items.filter((item) => picked.has(item.value)).sort(byName),
    ...items.filter((item) => !picked.has(item.value)).sort(byName),
  ];
};

/**
 * A search or report filter that takes several values: a checkbox list, with nothing ticked meaning
 * "All", no filter. Requested in UAT (the "CBR Pick list", 2026-11) for the highlighted dropdowns.
 *
 * <p>The picks show inside the field as tags — the code where the option has one — over Carbon's
 * own field, whose count tag and text are hidden. The field keeps its height: tags that do not fit
 * become "n more" after the last one shown, or "n selected" when none fits; either opens the list.
 * The fit is worked out again whenever the field's width changes or the user types in it.
 *
 * <p>Controlled, so Clear empties it with the rest of the criteria.
 */
const MultiCodeSelect: FC<Props> = ({
  id,
  titleText,
  placeholder,
  options,
  selected,
  onChange,
  disabled = false,
  filterable = false,
  invalidText,
  onBlur,
  size,
  unavailable,
}) => {
  const wrapper = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const summaryId = `${useId()}-summary`;

  const items = useMemo(() => [...options], [options]);
  const shortText = useMemo(() => tagTexts(options), [options]);
  // The picks in name order, as the list shows them once it opens.
  const picks = useMemo(
    () => items.filter((option) => selected.includes(option.value)).sort(byName),
    [items, selected],
  );

  const [open, setOpen] = useState(false);
  const [shownCount, setShownCount] = useState(picks.length);
  const [overlay, setOverlay] = useState<{
    top: number;
    left: number;
    height: number;
    width: number;
  }>();

  const control = useCallback(
    () =>
      wrapper.current?.querySelector<HTMLElement>(
        filterable ? 'input' : 'button.cds--list-box__field',
      ) ?? null,
    [filterable],
  );

  // Carbon passes no aria-disabled through, so it goes on the control itself.
  useLayoutEffect(() => {
    const element = control();
    if (!element) return;
    if (unavailable) element.setAttribute('aria-disabled', 'true');
    else element.removeAttribute('aria-disabled');
  }, [unavailable, control]);

  // The summary a screen reader hears on reaching the field, beside any helper Carbon links.
  useLayoutEffect(() => {
    const element = control();
    if (!element) return;
    const ids = (element.getAttribute('aria-describedby') ?? '')
      .split(/\s+/)
      .filter((each) => each && each !== summaryId);
    element.setAttribute('aria-describedby', [...ids, summaryId].join(' '));
  });

  /**
   * How many tags fit: the field's width less its padding, the room before the chevron (or the
   * error icon) and, while typing, the filter text's — then as many tags as fit with "n more"
   * after them, or none, for "n selected".
   */
  const fit = useCallback(() => {
    const root = wrapper.current;
    const field = root?.querySelector<HTMLElement>('.cds--list-box');
    const row = measure.current;
    if (!root || !field || !row) return;
    const rootBox = root.getBoundingClientRect();
    const fieldBox = field.getBoundingClientRect();
    const icons = [
      ...field.querySelectorAll<HTMLElement>(
        '.cds--list-box__menu-icon, .cds--list-box__invalid-icon, .cds--list-box__selection',
      ),
    ]
      .map((icon) => icon.getBoundingClientRect())
      .filter((box) => box.width > 0);
    const end = Math.min(fieldBox.right, ...icons.map((box) => box.left)) - BEFORE_CHEVRON;
    const room = end - fieldBox.left - PADDING - (filterable && open ? TYPING_ROOM : 0);

    const tags = [...row.querySelectorAll<HTMLElement>('[data-measure-tag]')].map(
      (tag) => tag.offsetWidth,
    );
    const more = row.querySelector<HTMLElement>('[data-measure-more]')?.offsetWidth ?? 0;
    let count = tags.length;
    for (; count > 0; count -= 1) {
      const used =
        tags.slice(0, count).reduce((sum, width) => sum + width, 0) +
        BETWEEN_TAGS * (count - 1) +
        (count < tags.length ? BETWEEN_TAGS + more : 0);
      if (used <= room) break;
    }
    setShownCount(count);
    const next = {
      top: Math.round(fieldBox.top - rootBox.top),
      left: Math.round(fieldBox.left - rootBox.left + PADDING),
      height: Math.round(fieldBox.height),
      width: Math.max(0, Math.round(room)),
    };
    // Unchanged, no render: the fit runs on every resize, and a field that re-renders for nothing
    // can drop a click in flight.
    setOverlay((current) =>
      current &&
      current.top === next.top &&
      current.left === next.left &&
      current.height === next.height &&
      current.width === next.width
        ? current
        : next,
    );
  }, [filterable, open]);

  useLayoutEffect(() => {
    fit();
  }, [fit, picks, invalidText]);

  useLayoutEffect(() => {
    const root = wrapper.current;
    if (!root || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => fit());
    observer.observe(root);
    return () => observer.disconnect();
  }, [fit]);

  // The filter text starts after the tags; with none, where Carbon puts it.
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!filterable) return;
    const input = control();
    if (!input) return;
    const width = picks.length > 0 ? (row.current?.offsetWidth ?? 0) : 0;
    input.style.paddingInlineStart = width > 0 ? `${PADDING + width + BEFORE_CHEVRON}px` : '';
  });

  // Carbon points each close button's aria-labelledby at its tooltip, which overrides the button's
  // aria-label ("Remove DKA - Thompson Rivers…") and is empty until the tooltip renders — leaving a
  // nameless button. Without it, the aria-label names the button.
  useLayoutEffect(() => {
    for (const button of row.current?.querySelectorAll('.cds--tag__close-icon') ?? []) {
      button.removeAttribute('aria-labelledby');
    }
  });

  const openList = () => {
    const element = control();
    if (!element || disabled || unavailable) return;
    element.focus();
    if (!open) element.click();
  };

  const remove = (value: string) => {
    onChange(
      items
        .filter((option) => selected.includes(option.value) && option.value !== value)
        .map((option) => option.value),
    );
    control()?.focus();
  };

  const change = ({ selectedItems: picked }: { selectedItems: MultiCodeOption[] | null }) => {
    const values = new Set((picked ?? []).map((option) => option.value));
    onChange(items.filter((option) => values.has(option.value)).map((option) => option.value));
  };

  const summary =
    picks.length === 0
      ? placeholder
      : picks.length <= 3
        ? `Selected: ${picks.map((option) => option.text).join(', ')}`
        : `${picks.length} selected`;

  // With picks, the field's own text gives way to the tags.
  const empty = picks.length === 0 ? placeholder : '';
  const visible = picks.slice(0, shownCount);
  const rest = picks.length - visible.length;

  const tag = (option: MultiCodeOption, measuring = false) => (
    <DismissibleTag
      key={option.value}
      type="high-contrast"
      size="md"
      text={shortText.get(option.value) ?? option.text}
      // The full option: over the tag on hover (`tagTitle`), and as the close button's name and its
      // tooltip on focus (`title`, `dismissTooltipLabel`), so a screen reader hears it, not the code.
      tagTitle={option.text}
      title={`Remove ${option.text}`}
      dismissTooltipLabel={`Remove ${option.text}`}
      disabled={disabled || Boolean(unavailable)}
      onClose={measuring ? undefined : () => remove(option.value)}
      {...(measuring ? { 'data-measure-tag': true } : {})}
    />
  );

  return (
    <div
      ref={wrapper}
      data-testid={id}
      // On the wrapper: focus moving within the box — the input, the list — bubbles here too, which
      // only marks the box visited a little early.
      onBlur={onBlur}
      className={[
        'multi-code-select',
        picks.length > 0 && 'multi-code-select--picked',
        unavailable && 'multi-code-select--unavailable',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {filterable ? (
        <FilterableMultiSelect<MultiCodeOption>
          id={id}
          titleText={titleText}
          placeholder={empty}
          items={items}
          itemToString={itemToString}
          selectedItems={picks}
          onChange={change}
          onMenuChange={setOpen}
          selectionFeedback="top-after-reopen"
          sortItems={picksFirst}
          disabled={disabled}
          invalid={Boolean(invalidText)}
          invalidText={invalidText}
          size={size}
          readOnly={Boolean(unavailable)}
          helperText={unavailable}
        />
      ) : (
        <MultiSelect<MultiCodeOption>
          id={id}
          titleText={titleText}
          label={empty}
          items={items}
          itemToString={itemToString}
          selectedItems={picks}
          onChange={change}
          onMenuChange={setOpen}
          selectionFeedback="top-after-reopen"
          sortItems={picksFirst}
          disabled={disabled}
          invalid={Boolean(invalidText)}
          invalidText={invalidText}
          size={size}
          readOnly={Boolean(unavailable)}
          helperText={unavailable}
        />
      )}

      {/* The tags, over the field. Only they and the link take the pointer; the rest of the field
          stays Carbon's, so a click beside them opens the list as before. */}
      {picks.length > 0 && overlay && (
        <div
          ref={row}
          className="multi-code-select__tags"
          style={{
            top: overlay.top,
            left: overlay.left,
            height: overlay.height,
            maxWidth: overlay.width,
          }}
        >
          {visible.map((option) => (
            <span key={option.value} className="multi-code-select__tag">
              {tag(option)}
            </span>
          ))}
          {rest > 0 && (
            <button
              type="button"
              className="multi-code-select__more"
              onClick={openList}
              data-testid={`${id}-more`}
            >
              {visible.length > 0 ? `${rest} more` : `${picks.length} selected`}
            </button>
          )}
        </div>
      )}

      {/* Every tag at its own width, unseen, to work out how many fit. */}
      <div ref={measure} className="multi-code-select__measure" aria-hidden="true" inert>
        {picks.map((option) => tag(option, true))}
        <span className="multi-code-select__more" data-measure-more>
          {picks.length} more
        </span>
      </div>

      <span id={summaryId} className="cds--visually-hidden" aria-live="polite">
        {summary}
      </span>
    </div>
  );
};

export default MultiCodeSelect;
