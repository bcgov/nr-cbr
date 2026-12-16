import { Button, Dropdown, Modal, TextInput } from '@carbon/react';
import { useState } from 'react';

import DateField from '@/pages/StructureDetail/DateField';
import { requiredFirst } from '@/pages/StructureDetail/documents/requiredFirst';

import type { ChangeEvent, FC } from 'react';

import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import { useReviewCheckLevels } from '@/hooks/useInspectionSearch';
import { toIso } from '@/pages/StructureDetail/dateBox';
import { byteLength } from '@/utils/textLimits';

type Option = { code: string; description: string };
type Field = 'checkLevelCode' | 'checkerInitials' | 'checkDate';
export type CheckValues = Record<Field, string>;

/**
 * The inspection report's "Routine Condition Inspection Roles and Responsibilities", word for word
 * — the PDF's text (INSPECTIONS_CONDUCTED_DETAIL.jrxml), so what is accepted here is what the report
 * says.
 */
export const ROLES_TEXT =
  'The professional engineer authenticating this inspection report is responsible for the review of the information supplied by the qualified inspector within this inspection and for all advice or recommendations provided as outcome of the findings within the inspection. The professional engineer is not responsible for the quality or completeness of the inspection itself as the inspector was not under the professional engineer’s direct supervision (unless otherwise noted). The professional engineer does not take responsibility for any as-constructed information supplied or completed by others that were not under direct supervision of the professional engineer.';

/** Whose initials, once a level is chosen: one's own at Level 1, the independent reviewer's above. */
const initialsHelpOf = (level: string): string | undefined => {
  if (!level) return undefined;
  return level === 'LVL1'
    ? 'Enter your own initials.'
    : "Enter the independent reviewer's initials.";
};

/** `CHECKER_INITIALS VARCHAR2(10 BYTE)`. */
const INITIALS_MAX = 10;

const checkErrorsOf = (values: CheckValues): Partial<Record<Field, string>> => {
  const errors: Partial<Record<Field, string>> = {};
  if (!values.checkLevelCode) errors.checkLevelCode = 'Check level is required.';
  if (!values.checkerInitials.trim()) errors.checkerInitials = "Checker's initials is required.";
  else if (byteLength(values.checkerInitials.trim()) > INITIALS_MAX) {
    errors.checkerInitials = `Checker's initials can be at most ${INITIALS_MAX} characters.`;
  }
  const iso = toIso(values.checkDate);
  if (!values.checkDate.trim()) errors.checkDate = 'Date of check is required.';
  else if (iso === null) errors.checkDate = 'Enter a date as yyyy/mm/dd.';
  else if (new Date(`${iso}T00:00`) > new Date()) {
    errors.checkDate = 'Date of check must not be after today.';
  }
  return errors;
};

/**
 * Inspection review acceptance (INS-03): Save inspection with Reviewed picked asks how the review
 * was checked — the level, the checker's initials and the date — then Accept marks it Reviewed.
 * Focus starts on Check level.
 */
const AcceptanceModal: FC<{
  today: string;
  pending: boolean;
  /** What the server refused, beside each of the dialog's fields. */
  serverErrors: Partial<Record<Field, string>>;
  onAccept: (values: CheckValues) => void;
  onCancel: () => void;
}> = ({ today, pending, serverErrors, onAccept, onCancel }) => {
  const levels = useReviewCheckLevels();
  const [values, setValues] = useState<CheckValues>({
    checkLevelCode: '',
    checkerInitials: '',
    checkDate: today,
  });
  const form = useFieldErrors<Field>(checkErrorsOf(values), serverErrors);
  const { shown } = form;
  const options: Option[] = levels.data ?? [];

  const change = (field: Field, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    form.change(field);
  };

  return (
    <Modal
      open
      passiveModal
      size="sm"
      className="inspection-record__acceptance"
      modalHeading="Inspection review acceptance"
      preventCloseOnClickOutside
      // Check level first: the dropdown's button is the first in the fields.
      selectorPrimaryFocus=".inspection-record__acceptance-fields button"
      onRequestClose={onCancel}
      data-testid="review-dialog"
    >
      <div className="inspection-record__acceptance-fields">
        <div onBlur={() => form.leave('checkLevelCode')}>
          <Dropdown
            id="review-checkLevelCode"
            data-testid="review-checkLevelCode"
            size="sm"
            titleText={requiredFirst('Check level', true)}
            label="Choose a check level"
            items={options}
            itemToString={(item: Option | null) => item?.description ?? ''}
            selectedItem={options.find((option) => option.code === values.checkLevelCode) ?? null}
            invalid={Boolean(shown.checkLevelCode)}
            invalidText={shown.checkLevelCode}
            onChange={({ selectedItem }: { selectedItem: Option | null }) =>
              change('checkLevelCode', selectedItem?.code ?? '')
            }
          />
        </div>
        <div className="inspection-record__acceptance-row">
          <TextInput
            id="review-checkerInitials"
            data-testid="review-checkerInitials"
            size="sm"
            labelText={requiredFirst("Checker's initials", true)}
            maxLength={10}
            value={values.checkerInitials}
            // Enabled from the start: only the helper depends on the level.
            helperText={initialsHelpOf(values.checkLevelCode)}
            invalid={Boolean(shown.checkerInitials)}
            invalidText={shown.checkerInitials}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              change('checkerInitials', event.target.value)
            }
            onBlur={() => form.leave('checkerInitials')}
          />
          <DateField
            id="review-checkDate"
            // Small, as Checker's initials beside it.
            size="sm"
            labelText={requiredFirst('Date of check', true)}
            helperText="yyyy/mm/dd"
            value={values.checkDate}
            invalidText={shown.checkDate}
            onChange={(value) => change('checkDate', value)}
            onBlur={() => form.leave('checkDate')}
          />
        </div>
      </div>

      <p className="inspection-record__disclaimer" data-testid="review-disclaimer">
        {ROLES_TEXT}
      </p>
      <p className="inspection-detail__dialog-question">
        <strong>Do you accept these values and mark this inspection Reviewed?</strong>
      </p>
      {/* The design's footer: Cancel (secondary) and Accept (primary), right-aligned. Our own
          buttons rather than the Modal's, so holdFocus keeps a click from being lost when leaving
          a field shows its error and moves them. */}
      <div className="inspection-record__acceptance-actions">
        <Button
          onMouseDown={holdFocus}
          kind="secondary"
          size="lg"
          onClick={onCancel}
          disabled={pending}
          data-testid="review-cancel"
        >
          Cancel
        </Button>
        <Button
          onMouseDown={holdFocus}
          kind="primary"
          size="lg"
          onClick={() => {
            if (form.submit()) onAccept(values);
          }}
          disabled={pending}
          data-testid="review-accept"
        >
          {pending ? 'Saving…' : 'Accept'}
        </Button>
      </div>
    </Modal>
  );
};

export default AcceptanceModal;
