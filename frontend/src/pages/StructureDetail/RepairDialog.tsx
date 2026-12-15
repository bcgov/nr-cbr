import { Checkbox, FormGroup, InlineNotification, TextArea, TextInput } from '@carbon/react';
import { useMemo, useState } from 'react';

import FieldWithCounter from '@/components/core/FieldWithCounter';
import DetailSidePanel from '@/components/DetailSidePanel';

import CodeDropdown from './CodeDropdown';
import { toBox, toIso } from './dateBox';
import DateField from './DateField';
import { requiredFirst } from './documents/requiredFirst';
import { number } from './format';
import { ItemField } from './itemsShared';
import { useReviewerStatuses } from './reviewerStatuses';

import type { RepairTypeOption, RepairUpdateRequest, StructureRepair } from './repairsResponse';
import type { ChangeEvent, FC, RefObject } from 'react';

import {
  useRepairGroupCodes,
  useRepairPriorityCodes,
  useRepairStatusCodes,
} from '@/hooks/useConfiguration';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import {
  useCreateStructureRepair,
  useStructureRepairTypes,
  useUpdateStructureRepair,
} from '@/hooks/useStructureSearch';
import { apiErrorMessage, apiFieldErrors } from '@/utils/apiError';
import { byteLength, overLimitError } from '@/utils/textLimits';

/** What the tab says once the panel has saved. */
export type RepairSaved = { number: string; statusCode: string; added: boolean };

type Props = {
  structureId: string;
  /** From an inspection's page: saved through it, and an added one raised by it. */
  inspectionId?: string;
  /**
   * The repair being edited, or null to add one. The panel is mounted only while it is open, so it
   * opens fresh each time.
   */
  repair: StructureRepair | null;
  /** What opened the panel, focused again on close. */
  launcherRef?: RefObject<HTMLElement | null>;
  /** The repair was saved; the panel closes after. */
  onSaved?: (saved: RepairSaved) => void;
  onClose: () => void;
};

/** The status every new repair starts in. */
const SUGGESTED = 'SUG';
/** The status that has a completed date and an actual cost. */
const COMPLETED = 'COM';
/** The type whose repair must be described. */
const DESCRIBED_TYPE = '800A';
/** The description column, in bytes. */
const TEXT_MAX = 2000;
/** The amount and quantity boxes: whole numbers, six digits at most. */
const AMOUNT_MAX = 999_999;

/** The form's values as typed: the numbers and the date are text until saved. */
type Values = {
  statusCode: string;
  priorityCode: string;
  completedDate: string;
  estimate: string;
  actualCost: string;
  typeCode: string;
  quantity: string;
  description: string;
};

type Field = keyof Values;
type Errors = Partial<Record<Field, string>>;

/** A typed amount as a number, null when blank, or NaN when it is not a whole number in range. */
const toAmount = (typed: string): number | null => {
  const trimmed = typed.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return Number.NaN;
  const value = Number(trimmed);
  return value > AMOUNT_MAX ? Number.NaN : value;
};

const amountError = (label: string, typed: string): string | undefined =>
  Number.isNaN(toAmount(typed)) ? `${label} must be a whole number from 0 to 999,999.` : undefined;

/** The form's own rules — the server's, checked before the round trip. */
const validate = (values: Values): Errors => {
  const errors: Errors = {};
  if (!values.statusCode) errors.statusCode = 'Status is required.';
  if (!values.priorityCode) errors.priorityCode = 'Priority is required.';
  if (values.statusCode === COMPLETED) {
    if (!values.completedDate.trim()) {
      errors.completedDate = 'Completed date is required when the status is Completed.';
    } else if (toIso(values.completedDate) === null) {
      errors.completedDate = 'Enter a date as yyyy/mm/dd.';
    }
  }
  errors.estimate = amountError('Estimate cost', values.estimate);
  errors.actualCost = amountError('Actual cost', values.actualCost);
  if (!values.typeCode) errors.typeCode = 'Repair type is required.';
  errors.quantity = amountError('Quantity', values.quantity);
  if (values.typeCode === DESCRIBED_TYPE && !values.description.trim()) {
    errors.description = 'Description is required for this repair type.';
  } else if (overLimitError(values.description, TEXT_MAX)) {
    errors.description = overLimitError(values.description, TEXT_MAX);
  }
  return errors;
};

/**
 * The types the ticked groups allow, each once, in the server's order (by group, then the type's
 * order) — or every type when no group is ticked.
 */
const typesFor = (options: RepairTypeOption[], groups: ReadonlySet<string>) => {
  const seen = new Set<string>();
  return options.filter((option) => {
    if (groups.size > 0 && !groups.has(option.groupCode)) return false;
    if (seen.has(option.code)) return false;
    seen.add(option.code);
    return true;
  });
};

/**
 * Add repair / Edit repair {n}: a 480px side panel that pushes the page aside.
 *
 * <p>Adding: the status is Suggested and cannot be changed, so the completed date and actual cost
 * are not offered; the number is the structure's next, given when saved.
 *
 * <p>Editing: Required and Not required offered to an inspection reviewer only (a repair already
 * in one opens with no status chosen for anyone else, who must pick another); Completed date and
 * Actual cost show only while the status is Completed, and are cleared when it moves off it.
 * Filter repair types only narrows the Repair type list, every type showing while none is ticked.
 *
 * <p>Errors sit beside their fields — the form's own rules, then whatever the server refused. A
 * save that fails for no field's sake shows at the top of the panel.
 */
const RepairDialog: FC<Props> = ({
  structureId,
  inspectionId,
  repair,
  launcherRef,
  onSaved,
  onClose,
}) => {
  const statuses = useRepairStatusCodes();
  const priorities = useRepairPriorityCodes();
  const groups = useRepairGroupCodes();
  const types = useStructureRepairTypes(structureId);
  const adding = repair === null;
  const create = useCreateStructureRepair(structureId, inspectionId);
  const update = useUpdateStructureRepair(structureId, inspectionId);
  const saving = create.isPending || update.isPending;
  const [failure, setFailure] = useState<string>();
  const ownLauncher = useMemo(() => ({ current: null }), []);

  const { offered: offeredStatuses, initial: initialStatus } = useReviewerStatuses(
    statuses.data,
    repair?.status.code ?? SUGGESTED,
  );

  const [values, setValues] = useState<Values>({
    statusCode: initialStatus,
    priorityCode: repair?.priority.code ?? '',
    completedDate: toBox(repair?.completedDate ?? null),
    estimate: number(repair?.estimate),
    actualCost: number(repair?.actualCost),
    typeCode: repair?.type.code ?? '',
    quantity: number(repair?.quantity),
    description: repair?.description ?? '',
  });
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  // Checked as the values change; each shown once its field is left, or at Save.
  const form = useFieldErrors<Field>(
    validate(values),
    adding ? create.fieldErrors : update.fieldErrors,
  );
  const shown: Errors = form.shown;
  const completed = !adding && values.statusCode === COMPLETED;

  const typeOptions = useMemo(() => {
    const listed = typesFor(types.data ?? [], ticked);
    // The stored type stays choosable while nothing narrows the list, even when the structure's
    // types no longer include it.
    const stored = repair?.type.code;
    if (stored && ticked.size === 0 && !listed.some((option) => option.code === stored)) {
      return [
        { code: stored, description: repair.type.description, unit: repair.unit, groupCode: '' },
        ...listed,
      ];
    }
    return listed;
  }, [types.data, ticked, repair]);
  const unit = typeOptions.find((option) => option.code === values.typeCode)?.unit ?? '';

  // A stored priority no longer current is still the repair's, so it stays in the list.
  const priorityOptions = useMemo(() => {
    const listed = priorities.data ?? [];
    const stored = repair?.priority;
    return stored?.code && !listed.some((option) => option.code === stored.code)
      ? [{ code: stored.code, description: stored.description ?? stored.code }, ...listed]
      : listed;
  }, [priorities.data, repair]);

  const change = (field: Field, value: string) => {
    setValues((current) => {
      const next = { ...current, [field]: value };
      // Off Completed, the completed date and actual cost are cleared.
      if (field === 'statusCode' && value !== COMPLETED) {
        next.completedDate = '';
        next.actualCost = '';
      }
      return next;
    });
    form.change(field);
  };

  const toggleGroup = (code: string, checked: boolean) => {
    const next = new Set(ticked);
    if (checked) next.add(code);
    else next.delete(code);
    setTicked(next);
    // A type the narrowed list no longer holds is cleared.
    const kept = typesFor(types.data ?? [], next).some((option) => option.code === values.typeCode);
    if (next.size > 0 && !kept) change('typeCode', '');
  };

  const failed = (error: unknown) => {
    // Field refusals show beside their fields; anything else at the top of the panel.
    if (Object.keys(apiFieldErrors(error)).length > 0) return;
    setFailure(
      `${adding ? 'The repair was not added.' : 'The repair was not saved.'} ${apiErrorMessage(
        error,
        'Try again, or contact support if this continues.',
      )}`,
    );
  };

  const save = () => {
    setFailure(undefined);
    if (!form.submit()) return;
    const request: RepairUpdateRequest = {
      statusCode: values.statusCode,
      priorityCode: values.priorityCode,
      completedDate: completed ? toIso(values.completedDate) : null,
      estimate: toAmount(values.estimate),
      actualCost: completed ? toAmount(values.actualCost) : null,
      typeCode: values.typeCode,
      quantity: toAmount(values.quantity),
      description: values.description,
    };
    if (repair === null) {
      create.mutate(
        {
          priorityCode: request.priorityCode,
          estimate: request.estimate,
          typeCode: request.typeCode,
          quantity: request.quantity,
          description: request.description,
        },
        {
          onSuccess: (created) => {
            onSaved?.({ number: String(created.number), statusCode: SUGGESTED, added: true });
            onClose();
          },
          onError: failed,
        },
      );
      return;
    }
    update.mutate(
      { repairId: repair.id, request },
      {
        onSuccess: () => {
          onSaved?.({
            number: number(repair.number),
            statusCode: request.statusCode,
            added: false,
          });
          onClose();
        },
        onError: failed,
      },
    );
  };

  const amount = (field: 'estimate' | 'actualCost' | 'quantity', label: string) => (
    <TextInput
      id={`repair-${field}`}
      data-testid={`repair-${field}`}
      labelText={label}
      size="sm"
      inputMode="numeric"
      value={values[field]}
      invalid={Boolean(shown[field])}
      invalidText={shown[field]}
      onChange={(event: ChangeEvent<HTMLInputElement>) => change(field, event.target.value)}
      onBlur={() => form.leave(field)}
    />
  );

  return (
    <DetailSidePanel
      open
      title={adding ? 'Add repair' : `Edit repair ${number(repair.number)}`}
      size="md"
      className="items-panel"
      // Add: Priority, the first field to fill; Edit: Status.
      initialFocusSelector={`#${adding ? 'repair-priority' : 'repair-status'} .cds--list-box__field`}
      launcherRef={launcherRef ?? ownLauncher}
      fallbackFocusSelector={[
        '[data-testid="structure-repair-add"]',
        '#structure-repairs-view .cds--list-box__field',
      ]}
      busy={saving}
      onClose={onClose}
      testId="repair-dialog"
      actions={[
        { label: 'Cancel', kind: 'tertiary', onClick: onClose, onMouseDown: holdFocus },
        {
          'label': adding ? 'Save repair' : 'Save changes',
          'kind': 'primary',
          'loading': saving,
          'onMouseDown': holdFocus,
          'onClick': () => {
            if (!saving) save();
          },
          'data-testid': 'repair-save',
        },
      ]}
    >
      <div className="items-panel__body">
        {failure && (
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title={failure}
            data-testid="repair-save-error"
          />
        )}

        <p className="items-panel__legend">{requiredFirst('Required fields', true)}</p>

        {adding ? (
          // A new repair is a suggestion until someone requires it.
          <ItemField label="Status" value="Suggested" />
        ) : (
          <CodeDropdown
            id="repair-status"
            label={requiredFirst('Status', true)}
            placeholder="Choose a status"
            items={offeredStatuses}
            value={values.statusCode}
            invalidText={shown.statusCode}
            onChange={(code) => change('statusCode', code)}
            onBlur={() => form.leave('statusCode')}
          />
        )}

        {completed && (
          <div className="items-panel__row">
            <DateField
              id="repair-completed-date"
              labelText={requiredFirst('Completed date', true)}
              helperText="yyyy/mm/dd"
              value={values.completedDate}
              invalidText={shown.completedDate}
              onChange={(value) => change('completedDate', value)}
              onBlur={() => form.leave('completedDate')}
            />
            {amount('actualCost', 'Actual cost ($)')}
          </div>
        )}

        <div className="items-panel__row">
          <CodeDropdown
            id="repair-priority"
            label={requiredFirst('Priority', true)}
            placeholder="Choose a priority"
            items={priorityOptions}
            value={values.priorityCode}
            invalidText={shown.priorityCode}
            onChange={(code) => change('priorityCode', code)}
            onBlur={() => form.leave('priorityCode')}
          />
          {amount('estimate', 'Estimate cost ($)')}
        </div>

        <FormGroup legendText="Filter repair types" data-testid="repair-groups">
          <div className="items-panel__groups">
            {(groups.data ?? []).map((group) => (
              <Checkbox
                key={group.code}
                id={`repair-group-${group.code}`}
                data-testid={`repair-group-${group.code}`}
                labelText={group.description}
                checked={ticked.has(group.code)}
                onChange={(_, { checked }) => toggleGroup(group.code, checked)}
              />
            ))}
          </div>
        </FormGroup>

        <CodeDropdown
          id="repair-type"
          label={requiredFirst('Repair type', true)}
          placeholder="Choose a repair type"
          items={typeOptions}
          value={values.typeCode}
          invalidText={shown.typeCode}
          onChange={(code) => change('typeCode', code)}
          onBlur={() => form.leave('typeCode')}
        />

        <div className="items-panel__row">
          {amount('quantity', unit ? `Quantity (${unit})` : 'Quantity')}
        </div>

        <FieldWithCounter used={byteLength(values.description)} limit={TEXT_MAX}>
          <TextArea
            id="repair-description"
            data-testid="repair-description"
            labelText={requiredFirst('Description', values.typeCode === DESCRIBED_TYPE)}
            rows={4}
            value={values.description}
            invalid={Boolean(shown.description)}
            invalidText={shown.description}
            onChange={(event) => change('description', event.target.value)}
            onBlur={() => form.leave('description')}
          />
        </FieldWithCounter>
      </div>
    </DetailSidePanel>
  );
};

export default RepairDialog;
