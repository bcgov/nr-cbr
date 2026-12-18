import { DatePicker, DatePickerInput } from '@carbon/react';
import { useRef } from 'react';

import type { Calendar } from './calendar';
import type { ChangeEvent, FC } from 'react';

import { useTypedDates } from '@/hooks/useTypedDates';

type End = 'start' | 'end';

type Props = {
  calendar: Calendar;
  /** The ids of the two boxes, `<id>-<field>`; also their test ids. */
  startId: string;
  endId: string;
  legend: string;
  start: string;
  end: string;
  startError?: string;
  endError?: string;
  disabled?: boolean;
  onChange: (which: End, value: string) => void;
  onLeave: (which: End) => void;
};

/**
 * A "from – to" pair of months or days — a calendar each, or typed. The legend carries the format,
 * "Inspection Date (yyyy/mm)", as every date field's label does; the boxes' labels are hidden
 * ("Inspection Date From" for a screen reader) and "From" / "To" are their placeholders, with a dash
 * between.
 *
 * <p>Each calendar is handed only a value it can read: Carbon pushes `value` into flatpickr on
 * every change, and flatpickr blanks the box when it cannot parse it, which would erase "2026/0"
 * as the user types on the way to "2026/01". Anything mid-edit leaves the last readable value in
 * place. Two single pickers rather than a range picker, which would clear a range with one end
 * blank — "from 2026/01 onwards" is a whole criterion here.
 */
const CalendarRangeField: FC<Props> = ({
  calendar,
  startId,
  endId,
  legend,
  start,
  end,
  startError,
  endError,
  disabled,
  onChange,
  onLeave,
}) => {
  const parsable = useRef({ start: '', end: '' });
  for (const [which, value] of [
    ['start', start],
    ['end', end],
  ] as const) {
    if (value === '' || calendar.readable(value)) {
      parsable.current[which] = value;
    }
  }

  // Text the calendar cannot read stays in the box, refused with its message — see the hook.
  const typedDates = useTypedDates({ [startId]: start, [endId]: end });

  const picker = (which: End, id: string, label: string, end: string, error?: string) => (
    <DatePicker
      datePickerType="single"
      dateFormat={calendar.format}
      parseDate={calendar.parse}
      value={parsable.current[which]}
      // The shared opt-in fix in `_overrides.scss`: Carbon pins a single picker to 18rem.
      className="cbr-date-picker"
      onChange={(dates: Date[]) =>
        onChange(which, typedDates.verdict(id, dates[0], calendar.write))
      }
    >
      <DatePickerInput
        id={id}
        data-testid={id}
        labelText={label}
        hideLabel
        placeholder={end}
        pattern={calendar.pattern}
        disabled={disabled}
        invalid={Boolean(error)}
        invalidText={error}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          typedDates.typed(id, event.target.value);
          onChange(which, event.target.value);
        }}
        onBlur={(event) => {
          onChange(which, typedDates.left(event.target));
          onLeave(which);
        }}
      />
    </DatePicker>
  );

  return (
    <fieldset className="report-criteria__range report-criteria__calendar-range">
      <legend className="cds--label">{`${legend} (${calendar.hint})`}</legend>
      <div className="report-criteria__range-inputs">
        {picker('start', startId, `${legend} From`, 'From', startError)}
        <span aria-hidden="true" className="report-criteria__range-dash">
          –
        </span>
        {picker('end', endId, `${legend} To`, 'To', endError)}
      </div>
    </fieldset>
  );
};

export default CalendarRangeField;
