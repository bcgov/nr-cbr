import { InlineNotification, TextArea } from '@carbon/react';
import { useEffect, useMemo, useRef, useState } from 'react';

import FieldWithCounter from '@/components/core/FieldWithCounter';
import DetailSidePanel from '@/components/DetailSidePanel';

import CodeDropdown from './CodeDropdown';
import { requiredFirst } from './documents/requiredFirst';
import { number } from './format';
import { ItemField } from './itemsShared';
import { useReviewerStatuses } from './reviewerStatuses';

import type { MonitorUpdateRequest, StructureMonitor } from './monitorsResponse';
import type { FC, RefObject } from 'react';

import { useMonitorFrequencyCodes, useMonitoringStatusCodes } from '@/hooks/useConfiguration';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import { useCreateStructureMonitor, useUpdateStructureMonitor } from '@/hooks/useStructureSearch';
import { apiErrorMessage, apiFieldErrors } from '@/utils/apiError';
import { byteLength, overLimitError } from '@/utils/textLimits';

/** What the tab says once the panel has saved. */
export type MonitorSaved = { number: string; statusCode: string; added: boolean };

type Props = {
  structureId: string;
  /** From an inspection's page: saved through it, and an added one raised by it. */
  inspectionId?: string;
  /**
   * The item being edited, or null to add one. The panel is mounted only while it is open, so it
   * opens fresh each time.
   */
  monitor: StructureMonitor | null;
  /** What opened the panel, focused again on close. */
  launcherRef?: RefObject<HTMLElement | null>;
  /** The item was saved; the panel closes after. */
  onSaved?: (saved: MonitorSaved) => void;
  onClose: () => void;
};

/** The frequency that needs words: Other. */
const OTHER_FREQUENCY = 'OTH';
/** The frequency a new item starts at: each inspection. Used only when the list offers it. */
const DEFAULT_FREQUENCY = 'INS';
/** The status every new item starts in. */
const SUGGESTED = 'SUG';
/** The description and frequency comment columns, in bytes. */
const TEXT_MAX = 2000;

type Errors = Partial<Record<keyof MonitorUpdateRequest, string>>;

/** The form's own rules — the server's, checked before the round trip. */
const validate = (values: MonitorUpdateRequest): Errors => {
  const errors: Errors = {};
  if (!values.statusCode) errors.statusCode = 'Status is required.';
  if (values.frequencyCode === OTHER_FREQUENCY && !values.frequencyComment.trim()) {
    errors.frequencyComment = 'Frequency comment is required when the frequency is Other.';
  } else if (overLimitError(values.frequencyComment, TEXT_MAX)) {
    errors.frequencyComment = overLimitError(values.frequencyComment, TEXT_MAX);
  }
  if (!values.description.trim()) {
    errors.description = 'Description is required.';
  } else if (overLimitError(values.description, TEXT_MAX)) {
    errors.description = overLimitError(values.description, TEXT_MAX);
  }
  return errors;
};

/**
 * Add monitoring item / Edit monitoring item {n}: a 480px side panel that pushes the page aside,
 * as Add repair's.
 *
 * <p>Adding: the status is Suggested and cannot be changed; the number is the structure's next,
 * given when saved. Editing: the status, the frequency (with its comment when Other) and the
 * description.
 *
 * <p>Errors sit beside their fields — the form's own rules, then whatever the server refused. A
 * save that fails for no field's sake shows at the top of the panel.
 */
const MonitorDialog: FC<Props> = ({
  structureId,
  inspectionId,
  monitor,
  launcherRef,
  onSaved,
  onClose,
}) => {
  const adding = monitor === null;
  const statuses = useMonitoringStatusCodes();
  const frequencies = useMonitorFrequencyCodes();
  const create = useCreateStructureMonitor(structureId, inspectionId);
  const update = useUpdateStructureMonitor(structureId, inspectionId);
  const saving = create.isPending || update.isPending;
  const [failure, setFailure] = useState<string>();
  const ownLauncher = useMemo(() => ({ current: null }), []);

  const { offered: offeredStatuses, initial: initialStatus } = useReviewerStatuses(
    statuses.data,
    monitor?.status.code ?? SUGGESTED,
  );

  const [values, setValues] = useState<MonitorUpdateRequest>({
    statusCode: initialStatus,
    frequencyCode: monitor?.frequency.code ?? '',
    frequencyComment: monitor?.frequencyComment ?? '',
    description: monitor?.description ?? '',
  });
  // Checked as the values change; each shown once its field is left, or at Save.
  const form = useFieldErrors<keyof MonitorUpdateRequest>(
    validate(values),
    adding ? create.fieldErrors : update.fieldErrors,
  );
  const shown: Errors = form.shown;

  // A new item starts at the default frequency, once the list shows it exists — a code the list
  // does not offer would be refused on save.
  const frequencyTouched = useRef(false);
  useEffect(() => {
    if (!adding || frequencyTouched.current) return;
    if ((frequencies.data ?? []).some((option) => option.code === DEFAULT_FREQUENCY)) {
      setValues((current) => ({ ...current, frequencyCode: DEFAULT_FREQUENCY }));
    }
  }, [adding, frequencies.data]);

  // "None" first, so a frequency can be taken off again.
  const frequencyOptions = useMemo(
    () => [{ code: '', description: 'None' }, ...(frequencies.data ?? [])],
    [frequencies.data],
  );

  const change = <K extends keyof MonitorUpdateRequest>(field: K, value: string) => {
    if (field === 'frequencyCode') frequencyTouched.current = true;
    setValues((current) => ({ ...current, [field]: value }));
    form.change(field);
  };

  const failed = (error: unknown) => {
    // Field refusals show beside their fields; anything else at the top of the panel.
    if (Object.keys(apiFieldErrors(error)).length > 0) return;
    setFailure(
      `${
        adding ? 'The monitoring item was not added.' : 'The monitoring item was not saved.'
      } ${apiErrorMessage(error, 'Try again, or contact support if this continues.')}`,
    );
  };

  const save = () => {
    setFailure(undefined);
    if (!form.submit()) return;
    // The comment goes only with Other, as the server keeps it only then.
    const frequencyComment =
      values.frequencyCode === OTHER_FREQUENCY ? values.frequencyComment : '';

    if (monitor === null) {
      create.mutate(
        {
          frequencyCode: values.frequencyCode,
          frequencyComment,
          description: values.description,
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
      { monitorId: monitor.id, request: { ...values, frequencyComment } },
      {
        onSuccess: () => {
          onSaved?.({
            number: number(monitor.number),
            statusCode: values.statusCode,
            added: false,
          });
          onClose();
        },
        onError: failed,
      },
    );
  };

  return (
    <DetailSidePanel
      open
      title={adding ? 'Add monitoring item' : `Edit monitoring item ${number(monitor.number)}`}
      size="md"
      className="items-panel"
      // Add: Frequency, the first field to fill; Edit: Status.
      initialFocusSelector={`#${adding ? 'monitor-frequency' : 'monitor-status'} .cds--list-box__field`}
      launcherRef={launcherRef ?? ownLauncher}
      fallbackFocusSelector={[
        '[data-testid="structure-monitor-add"]',
        '#structure-monitors-view .cds--list-box__field',
      ]}
      busy={saving}
      onClose={onClose}
      testId="monitor-dialog"
      actions={[
        { label: 'Cancel', kind: 'tertiary', onClick: onClose, onMouseDown: holdFocus },
        {
          'label': adding ? 'Save monitoring item' : 'Save changes',
          'kind': 'primary',
          'loading': saving,
          'onMouseDown': holdFocus,
          'onClick': () => {
            if (!saving) save();
          },
          'data-testid': 'monitor-save',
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
            data-testid="monitor-save-error"
          />
        )}

        <p className="items-panel__legend">{requiredFirst('Required fields', true)}</p>

        {adding ? (
          // A new item is a suggestion until someone requires it.
          <ItemField label="Status" value="Suggested" />
        ) : (
          <CodeDropdown
            id="monitor-status"
            label={requiredFirst('Status', true)}
            placeholder="Choose a status"
            items={offeredStatuses}
            value={values.statusCode}
            invalidText={shown.statusCode}
            onChange={(code) => change('statusCode', code)}
            onBlur={() => form.leave('statusCode')}
          />
        )}

        {/* Full width: the longer frequencies are cut off in a half column. */}
        <CodeDropdown
          id="monitor-frequency"
          label="Frequency"
          placeholder="Choose a frequency"
          items={frequencyOptions}
          value={values.frequencyCode}
          invalidText={shown.frequencyCode}
          onChange={(code) => change('frequencyCode', code)}
          onBlur={() => form.leave('frequencyCode')}
        />

        {values.frequencyCode === OTHER_FREQUENCY && (
          <FieldWithCounter used={byteLength(values.frequencyComment)} limit={TEXT_MAX}>
            <TextArea
              id="monitor-frequency-comment"
              data-testid="monitor-frequency-comment"
              labelText={requiredFirst('Frequency comment', true)}
              rows={2}
              value={values.frequencyComment}
              invalid={Boolean(shown.frequencyComment)}
              invalidText={shown.frequencyComment}
              onChange={(event) => change('frequencyComment', event.target.value)}
              onBlur={() => form.leave('frequencyComment')}
            />
          </FieldWithCounter>
        )}

        <FieldWithCounter used={byteLength(values.description)} limit={TEXT_MAX}>
          <TextArea
            id="monitor-description"
            data-testid="monitor-description"
            labelText={requiredFirst('Description', true)}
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

export default MonitorDialog;
