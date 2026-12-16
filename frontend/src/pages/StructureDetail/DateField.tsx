import { DatePicker, DatePickerInput } from '@carbon/react';
import { useRef } from 'react';

import { DATE_FORMAT, fromCalendar, toBox, toIso } from './dateBox';

import type { ChangeEvent, FC, ReactNode } from 'react';

type Props = {
  id: string;
  labelText: ReactNode;
  /** What the box holds, `yyyy/mm/dd` or part of one while it is typed. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalidText?: string;
  /** When the box is left — for showing its error from then on. */
  onBlur?: () => void;
  /** Under the box — the format, where the label does not carry it. */
  helperText?: string;
  /** The last day the calendar offers, `yyyy-MM-dd` — later days are disabled. */
  maxDate?: string;
  /** Carbon's field size; `sm` beside the small inputs of the inspection record. Default `md`. */
  size?: 'sm' | 'md' | 'lg';
};

/**
 * A date box with its calendar, typed as legacy's `yyyy/mm/dd`. The caller's label carries the
 * format — "Date of Inspection (yyyy/mm/dd)" — as every date field's does.
 *
 * <p>Only a whole date (or none) goes back to the picker: flatpickr parses the value it is handed,
 * and handing it each half-typed keystroke would rewrite the box under the user's cursor.
 */
const DateField: FC<Props> = ({
  id,
  labelText,
  value,
  onChange,
  disabled,
  invalidText,
  onBlur,
  helperText,
  maxDate,
  size,
}) => {
  const pickerDate = useRef('');
  if (!value || toIso(value) !== null) {
    pickerDate.current = value;
  }
  return (
    <DatePicker
      datePickerType="single"
      dateFormat={DATE_FORMAT}
      value={pickerDate.current}
      maxDate={maxDate ? toBox(maxDate) : undefined}
      // The shared fix in `_overrides.scss`: Carbon hard-codes a single picker to 18rem.
      className="cbr-date-picker"
      onChange={(dates: Date[]) => onChange(dates[0] ? fromCalendar(dates[0]) : '')}
    >
      <DatePickerInput
        id={id}
        data-testid={id}
        // One span, because Carbon lays a date picker's label out as flex: an asterisk on its own
        // would be a flex item, lifted off the text's baseline.
        labelText={<span>{labelText}</span>}
        disabled={disabled}
        invalid={Boolean(invalidText)}
        invalidText={invalidText}
        helperText={helperText}
        size={size}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
        onBlur={onBlur}
      />
    </DatePicker>
  );
};

export default DateField;
