import { ComboBox, Loading } from '@carbon/react';
import { useLayoutEffect, useState, type FC } from 'react';

import { usePickFieldsContext } from '@/components/core/PickFields/context';
import { MIN_ROAD_NAME_TERM_LENGTH, useRoadNames } from '@/hooks/useRoadNames';
import { ROAD_LOOKUP_UNAVAILABLE, isRoadLookupUnavailable } from '@/services/road.service';
import { roadNameCase } from '@/utils/roadName';

import '../ClientCombo/clientCombo.scss';

export const NO_ROADS = 'No roads found. Check the spelling and try again';
export const PICK_A_ROAD = 'Select a road from the list';

/** The one line the list shows when nothing matches: there, but not a choice. */
type NoMatch = { noMatch: true; disabled: true };
const NO_MATCH: NoMatch = { noMatch: true, disabled: true };
type Item = string | NoMatch;

type Props = {
  id: string;
  /** The road name picked, or `''` for none. */
  value: string;
  /** A name was picked, or the field was cleared (`''`). */
  onChange: (roadName: string) => void;
  disabled?: boolean;
  /** The field's label; the reports keep their "Forest Service Road". */
  titleText?: string;
  /** Carbon's field size; the search forms use sm. */
  size?: 'sm' | 'md' | 'lg';
};

/**
 * Forest service road: a pick list of LRMOPS's road names.
 *
 * <p>The search matches the name picked <b>exactly</b>, so the field takes a pick, not free text.
 * Matching exactly is what keeps the filter cheap — a partial name could stand for thousands of
 * LRMOPS road sections, an exact one for a handful — and the list is what makes exact usable, as
 * LRMOPS spells the same road several ways.
 *
 * <p>Text typed and not picked stays in the box, with "Select a road from the list" once the field
 * is left or the form refuses to run because of it (`PickFieldsContext`), until a road is picked or
 * the text cleared. Remounted on the form's Clear all, which empties it.
 */
const RoadNameCombo: FC<Props> = (props) => {
  const form = usePickFieldsContext();
  return <RoadNameComboField key={form?.resetToken ?? 0} {...props} />;
};

const RoadNameComboField: FC<Props> = ({
  id,
  value,
  onChange,
  disabled,
  titleText = 'Forest Service Road',
  size,
}) => {
  const form = usePickFieldsContext();
  const [term, setTerm] = useState(roadNameCase(value));
  const [left, setLeft] = useState(false);

  // Picking a name puts it in the input, which would otherwise ask for it again.
  const picked = term.trim() !== '' && term.trim() === roadNameCase(value).trim();
  const searchTerm = picked ? '' : term;
  const { data: names = [], isFetching, isSuccess, error } = useRoadNames(searchTerm);
  const unavailable = error != null && isRoadLookupUnavailable(error);
  const noMatch =
    isSuccess &&
    !isFetching &&
    names.length === 0 &&
    searchTerm.trim().length >= MIN_ROAD_NAME_TERM_LENGTH;
  const items: Item[] = noMatch ? [NO_MATCH] : names;

  const unpicked = term.trim() !== '' && !picked;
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
        // Typed text stays when the field is left, so it can be corrected rather than retyped.
        allowCustomValue
        titleText={
          <span className="client-combo__label">
            {titleText}
            {isFetching && (
              <Loading
                small
                withOverlay={false}
                description="Searching road names"
                className="client-combo__spinner"
              />
            )}
          </span>
        }
        helperText={`Enter at least ${MIN_ROAD_NAME_TERM_LENGTH} characters of the road name`}
        invalid={unavailable || showUnpicked}
        invalidText={unavailable ? ROAD_LOOKUP_UNAVAILABLE : PICK_A_ROAD}
        items={items}
        // Shown in mixed case; the name picked is passed on as LRMOPS stores it.
        itemToString={(item: Item | null) =>
          typeof item === 'string' ? roadNameCase(item) : item ? NO_ROADS : ''
        }
        selectedItem={value || null}
        // Text edited after a pick no longer matches it, so counts as unpicked: the form will not
        // search on the old pick while the box says something else.
        onInputChange={(text: string) => setTerm(text ?? '')}
        onChange={({ selectedItem }: { selectedItem?: Item | null }) => {
          // A name from the list is a pick. Text the user typed comes back here too when the field
          // is left (allowCustomValue), and is not one.
          if (typeof selectedItem === 'string' && names.includes(selectedItem)) {
            setTerm(roadNameCase(selectedItem));
            onChange(selectedItem);
          } else if (selectedItem == null && term.trim() === '') {
            onChange('');
          }
        }}
      />
      {/* Said aloud when the list finds nothing: the line in the list is not reached by typing. */}
      <span className="cds--visually-hidden" aria-live="polite">
        {noMatch ? NO_ROADS : ''}
      </span>
    </div>
  );
};

export default RoadNameCombo;
