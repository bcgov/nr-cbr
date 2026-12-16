import { Chat, Edit, Inspection as InspectionIcon, Location, Stamp } from '@carbon/icons-react';
import { Button, Checkbox, Dropdown, InlineNotification, TextArea, TextInput } from '@carbon/react';
import { useState } from 'react';

import ExternalLink from '@/components/core/ExternalLink';
import FieldWithCounter from '@/components/core/FieldWithCounter';
import DateField from '@/pages/StructureDetail/DateField';
import { requiredFirst } from '@/pages/StructureDetail/documents/requiredFirst';

import {
  CARD_STATUSES,
  REVIEWED,
  canChangeStatus,
  isReopening,
  offeredStatuses,
  requiredOf,
  statusWarningOf,
} from './inspectionEditRules';
import {
  FieldBox,
  FieldPair,
  FieldRow,
  ReadOnly,
  RecordCard,
  RequiredLegend,
  Section,
  StatusHistoryModal,
  StatusTag,
} from './InspectionViews';
import { FREQUENCIES, OTHER_REASON, REASON_TEXT_MAX, suggestedNextDate } from './reviewRules';

import type { InspectionDetailResponse } from './inspectionDetail';
import type { RecordDraft } from './recordForm';
import type { useInspectionRecord } from './useInspectionRecord';
import type { StructureDetailResponse } from '@/pages/StructureDetail/structureResponse';
import type { ChangeEvent, FC, ReactNode } from 'react';

import { useAuthorization } from '@/hooks/useAuthorization';
import { useInspectionReportStatusCodes } from '@/hooks/useConfiguration';
import { COMMENT_MAX } from '@/pages/NewInspection/inspectionRules';
import { fromCalendar, toIso } from '@/pages/StructureDetail/dateBox';
import { describe, money, number, yesNo } from '@/pages/StructureDetail/format';
import { formatShortDate } from '@/utils/date';
import { roadNameCase } from '@/utils/roadName';
import { byteLength } from '@/utils/textLimits';

type RecordForm = ReturnType<typeof useInspectionRecord>;

/** Today, `yyyy-MM-dd`, in the user's own day. */
const todayIso = () => toIso(fromCalendar(new Date())) ?? '';

type Option = { code: string; description: string };

/** The Approaches tab's Posted Load Rating answer, as legacy's dialog showed it. */
const postedLoadRatingOf = (inspection: InspectionDetailResponse) =>
  inspection.items.find((item) => item.subsectionCode === 'APP' && item.questionCode === 'PLR')
    ?.answer ?? null;

/** A recreation site, whose district and road read differently. */
const RECREATION = 'REC';

/**
 * The structure inspected and its site — shown on this tab only, on the 4-column grid (INS-01):
 * Structure # and Site # at inspection sharing the first column, then the crossing and the type;
 * the district and management area; the road's fields and the maintainer.
 */
const StructureSection: FC<{
  inspection: InspectionDetailResponse;
  structure: StructureDetailResponse | undefined;
}> = ({ inspection, structure }) => {
  const site = structure?.site ?? null;
  const recreation = site?.siteTypeCode === RECREATION;
  const projectFile = [site?.forestFileId, site?.roadSectionId].filter(Boolean).join('-');
  return (
    <Section title="Structure and site" icon={Location} testId="inspection-section-structure">
      <FieldRow>
        <FieldPair>
          <ReadOnly
            label="Structure #"
            half
            value={
              inspection.structureId ? (
                <ExternalLink to={`/inventory/structure/${inspection.structureId}`}>
                  {inspection.structureName ?? inspection.structureId}
                </ExternalLink>
              ) : null
            }
          />
          <ReadOnly
            label="Site # at inspection"
            half
            value={
              inspection.siteAtTimeOfInspection ? (
                <ExternalLink to={`/inventory/site/${inspection.siteAtTimeOfInspection}`}>
                  {inspection.siteAtTimeOfInspection}
                </ExternalLink>
              ) : null
            }
          />
        </FieldPair>
        <ReadOnly label="Crossing name" value={site?.crossingName} />
        <ReadOnly label="Type/class" value={structure ? describe(structure.typeClass) : null} />
      </FieldRow>
      <FieldRow>
        <ReadOnly
          label={recreation ? 'Recreation district' : 'Forest district'}
          value={site?.districtName}
        />
        {!recreation && <ReadOnly label="Management area" value={site?.managementAreaName} />}
      </FieldRow>
      <FieldRow>
        <ReadOnly label="Project file ID#-Br." value={projectFile} />
        <ReadOnly
          label={recreation ? 'Project name' : 'Forest service road'}
          value={recreation ? site?.projectName : roadNameCase(site?.forestServiceRoad)}
        />
        <ReadOnly label="Kilometres" value={site?.kilometres} />
        <ReadOnly label="Designated maintainer" value={site?.maintainerLabel} />
      </FieldRow>
    </Section>
  );
};

/** A Carbon Dropdown of code options, small, its label above, "Choose…" while empty. */
const CodeDropdown: FC<{
  id: string;
  label: ReactNode;
  options: Option[];
  value: string;
  placeholder?: string;
  invalidText?: string;
  disabled?: boolean;
  helperText?: string;
  onChange: (code: string) => void;
  onBlur: () => void;
}> = ({
  id,
  label,
  options,
  value,
  placeholder,
  invalidText,
  disabled,
  helperText,
  onChange,
  onBlur,
}) => (
  <div onBlur={onBlur}>
    <Dropdown
      id={id}
      data-testid={id}
      size="sm"
      titleText={label}
      label={placeholder ?? 'Choose an option'}
      // The placeholder in grey while it shows — nothing chosen, or a value not offered.
      className={
        options.some((option) => option.code === value) ? undefined : 'dropdown--placeholder'
      }
      items={options}
      itemToString={(item: Option | null) => item?.description ?? ''}
      selectedItem={options.find((option) => option.code === value) ?? null}
      invalid={Boolean(invalidText)}
      invalidText={invalidText}
      disabled={disabled}
      helperText={helperText}
      onChange={({ selectedItem }: { selectedItem: Option | null }) =>
        onChange(selectedItem?.code ?? '')
      }
    />
  </div>
);

/**
 * The Inspection tab: one card — the structure and its site, the inspection, the inspector's
 * comments and the review. Every field open while the inspection may be edited; read only once it
 * is Reviewed (until Change status) and for users who do not edit inspections.
 */
const InspectionTab: FC<{
  inspection: InspectionDetailResponse;
  structure: StructureDetailResponse | undefined;
  record: RecordForm;
  editable: boolean;
  /** Change status is open on a Reviewed inspection: its status only, back to an open one. */
  reopening: boolean;
  onReopen: () => void;
}> = ({ inspection, structure, record, editable, reopening, onReopen }) => {
  const {
    isPeng,
    isInspectionReviewer,
    canDelete: level2,
    canWriteInspection,
  } = useAuthorization();
  const statuses = useInspectionReportStatusCodes();
  const [history, setHistory] = useState(false);
  const { draft, update, fields } = record;
  const { shown } = fields;
  const current = inspection.status.code;
  const required = requiredOf(draft.card, inspection);
  const latest = inspection.statusHistory[0];

  const setCard = <K extends keyof RecordDraft['card']>(field: K, value: RecordDraft['card'][K]) =>
    update((d) => ({ ...d, card: { ...d.card, [field]: value } }), field);
  const setReview = <K extends keyof RecordDraft['review']>(
    field: K,
    value: RecordDraft['review'][K],
  ) => update((d) => ({ ...d, review: { ...d.review, [field]: value } }), field);

  const text = (
    field: 'inspectorName' | 'inspectorCompanyName' | 'cost',
    label: ReactNode,
    half = false,
  ) => (
    <FieldBox half={half}>
      <TextInput
        id={`inspection-edit-${field}`}
        data-testid={`inspection-edit-${field}`}
        size="sm"
        labelText={label}
        inputMode={field === 'cost' ? 'numeric' : undefined}
        maxLength={field === 'cost' ? 6 : 255}
        value={draft.card[field]}
        invalid={Boolean(shown[field])}
        invalidText={shown[field]}
        onChange={(event: ChangeEvent<HTMLInputElement>) => setCard(field, event.target.value)}
        onBlur={() => fields.leave(field)}
      />
    </FieldBox>
  );

  const historyButton = (
    <Button
      kind="ghost"
      size="sm"
      data-testid="status-history-open"
      onClick={() => setHistory(true)}
    >
      View history
    </Button>
  );

  const statusSetBy = <ReadOnly label="Status set by" value={latest?.changedBy} />;
  const statusDate = (
    <ReadOnly label="Status date" value={formatShortDate(latest?.changedAt?.slice(0, 10))} />
  );

  // How the inspection was reviewed: on a Reviewed inspection, read only — also while Change status
  // is open (INS-07, INS-08), under the status and its warning.
  const reviewDetails = (
    <>
      <FieldRow testId="inspection-review-check">
        <ReadOnly label="Check level" value={inspection.review.checkLevel.description} />
        <ReadOnly label="Checker's initials" value={inspection.review.checkerInitials} />
        <ReadOnly label="Date of check" value={formatShortDate(inspection.review.checkDate)} />
      </FieldRow>
      <FieldRow>
        <ReadOnly label="Load rating reason" value={describe(inspection.review.loadRatingReason)} />
        <ReadOnly
          label="Load rating reason comment"
          value={inspection.review.loadRatingReasonComment}
        />
      </FieldRow>
    </>
  );
  const reviewComments = (
    <FieldRow>
      <ReadOnly label="Inspection review comments" value={inspection.review.pengComment} wide />
    </FieldRow>
  );

  // ——— Read only: Reviewed (until Change status), or a user who does not edit inspections ———
  if (!editable && !reopening) {
    const reviewed = isReopening(current);
    return (
      <RecordCard testId="inspection-inspection-card">
        <StructureSection inspection={inspection} structure={structure} />
        <Section title="Inspection" icon={InspectionIcon} testId="inspection-section-inspection">
          <FieldRow>
            <FieldPair>
              <ReadOnly label="Inspection type" value={describe(inspection.type)} half />
              <ReadOnly
                label="Date of inspection"
                value={formatShortDate(inspection.inspectionDate)}
                half
              />
            </FieldPair>
            <ReadOnly label="Inspector name" value={inspection.inspectorName} />
            <ReadOnly label="Inspection company name" value={inspection.inspectorCompanyName} />
            <ReadOnly
              label="Detailed inspection recommended"
              value={yesNo(inspection.professionalInspectionRequired)}
            />
            <ReadOnly label="Cost of inspection" value={money(inspection.cost)} half />
          </FieldRow>
        </Section>
        <Section title="Inspector comments" icon={Chat} testId="inspection-section-comments">
          <ReadOnly label="Comments" value={inspection.inspectionComment} wide />
        </Section>
        <Section
          title="Inspection review"
          icon={Stamp}
          testId="inspection-section-review"
          action={
            reviewed &&
            canWriteInspection && (
              <Button
                kind="tertiary"
                size="sm"
                renderIcon={Edit}
                data-testid="inspection-change-status"
                onClick={onReopen}
              >
                Change status
              </Button>
            )
          }
        >
          <FieldRow>
            <ReadOnly
              label="Report status"
              value={
                <span className="inspection-record__status">
                  <StatusTag status={inspection.status} size="md" />
                  {historyButton}
                </span>
              }
            />
            {statusSetBy}
            {statusDate}
            <ReadOnly
              label="Load rating (tonnes)"
              value={number(inspection.review.loadRating)}
              half
            />
          </FieldRow>
          {reviewed && reviewDetails}
          {reviewComments}
        </Section>
        {history && (
          <StatusHistoryModal inspection={inspection} onClose={() => setHistory(false)} />
        )}
      </RecordCard>
    );
  }

  // ——— Change status on a Reviewed inspection: the status alone ———
  const offered = reopening
    ? (statuses.data ?? []).filter((status) => CARD_STATUSES.has(status.code))
    : offeredStatuses(statuses.data ?? [], current, isInspectionReviewer);
  const statusField = canChangeStatus(current, isPeng) ? (
    <FieldBox half>
      <CodeDropdown
        id="inspection-edit-statusCode"
        label={requiredFirst('Report status', true)}
        options={offered}
        value={reopening && !CARD_STATUSES.has(draft.card.statusCode) ? '' : draft.card.statusCode}
        placeholder="Choose a status"
        invalidText={shown.statusCode}
        onChange={(code) => setCard('statusCode', code)}
        onBlur={() => fields.leave('statusCode')}
      />
    </FieldBox>
  ) : (
    <ReadOnly label="Report status" value={<StatusTag status={inspection.status} />} half />
  );

  const reviewing = draft.card.statusCode === REVIEWED && !reopening;
  // What saving the picked status does beyond the record, until it is saved (INS-06 to INS-08).
  const statusWarning =
    draft.card.statusCode !== current
      ? statusWarningOf(draft.card.statusCode, current, todayIso())
      : undefined;
  const pickedLabel =
    (statuses.data ?? []).find((status) => status.code === draft.card.statusCode)?.description ??
    draft.card.statusCode;
  const ratingRequired = reviewing;

  return (
    <RecordCard testId="inspection-inspection-card">
      <RequiredLegend />
      <StructureSection inspection={inspection} structure={structure} />

      <Section title="Inspection" icon={InspectionIcon} testId="inspection-section-inspection">
        {reopening ? (
          <FieldRow>
            <FieldPair>
              <ReadOnly label="Inspection type" value={describe(inspection.type)} half />
              <ReadOnly
                label="Date of inspection"
                value={formatShortDate(inspection.inspectionDate)}
                half
              />
            </FieldPair>
            <ReadOnly label="Inspector name" value={inspection.inspectorName} />
            <ReadOnly label="Inspection company name" value={inspection.inspectorCompanyName} />
            <ReadOnly
              label="Detailed inspection recommended"
              value={yesNo(inspection.professionalInspectionRequired)}
            />
            <ReadOnly label="Cost of inspection" value={money(inspection.cost)} half />
          </FieldRow>
        ) : (
          <>
            <FieldRow>
              <FieldPair>
                <ReadOnly label="Inspection type" value={describe(inspection.type)} half />
                <FieldBox half>
                  <DateField
                    id="inspection-edit-date"
                    // Small, as the inputs beside it.
                    size="sm"
                    labelText={requiredFirst('Date of inspection', required.inspectionDate)}
                    helperText="yyyy/mm/dd"
                    value={draft.card.inspectionDate}
                    invalidText={shown.inspectionDate}
                    onChange={(value) => setCard('inspectionDate', value)}
                    onBlur={() => fields.leave('inspectionDate')}
                  />
                </FieldBox>
              </FieldPair>
              {text('inspectorName', requiredFirst('Inspector name', required.inspectorName))}
              {text(
                'inspectorCompanyName',
                requiredFirst('Inspection company name', required.inspectorCompanyName),
              )}
              <FieldBox>
                <div className="inspection-record__checkbox">
                  <Checkbox
                    id="inspection-edit-professional"
                    data-testid="inspection-edit-professional"
                    labelText="Detailed inspection recommended"
                    checked={draft.card.professionalInspectionRequired}
                    // A Level 2 user's to change, as legacy.
                    disabled={!level2}
                    onChange={(_, { checked }) =>
                      setCard('professionalInspectionRequired', checked)
                    }
                  />
                </div>
              </FieldBox>
            </FieldRow>
            <FieldRow>{text('cost', 'Cost of inspection ($)', true)}</FieldRow>
          </>
        )}
      </Section>

      <Section title="Inspector comments" icon={Chat} testId="inspection-section-comments">
        {reopening ? (
          <ReadOnly label="Comments" value={inspection.inspectionComment} wide />
        ) : (
          <FieldWithCounter used={byteLength(draft.card.inspectionComment)} limit={COMMENT_MAX}>
            <TextArea
              id="inspection-edit-comment"
              data-testid="inspection-edit-comment"
              className="inspection-record__comment-box"
              labelText="Comments"
              rows={4}
              value={draft.card.inspectionComment}
              invalid={Boolean(shown.inspectionComment)}
              invalidText={shown.inspectionComment}
              onChange={(event) => setCard('inspectionComment', event.target.value)}
              onBlur={() => fields.leave('inspectionComment')}
            />
          </FieldWithCounter>
        )}
      </Section>

      <Section title="Inspection review" icon={Stamp} testId="inspection-section-review">
        <FieldRow>
          <FieldBox>
            <div className="inspection-record__status-field">
              {statusField}
              {historyButton}
            </div>
          </FieldBox>
          {statusSetBy}
          {statusDate}
          {reopening ? (
            <ReadOnly
              label="Load rating (tonnes)"
              value={number(inspection.review.loadRating)}
              half
            />
          ) : (
            <FieldBox half>
              <TextInput
                id="inspection-edit-loadRating"
                data-testid="inspection-edit-loadRating"
                size="sm"
                labelText={requiredFirst('Load rating (tonnes)', ratingRequired)}
                inputMode="numeric"
                maxLength={6}
                value={draft.loadRating}
                invalid={Boolean(shown.loadRating)}
                invalidText={shown.loadRating}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  update((d) => ({ ...d, loadRating: event.target.value }), 'loadRating')
                }
                onBlur={() => fields.leave('loadRating')}
              />
            </FieldBox>
          )}
        </FieldRow>

        {statusWarning && (
          <InlineNotification
            kind="warning"
            lowContrast
            hideCloseButton
            className="inspection-record__status-warning"
            title={`Changing status to ${pickedLabel}`}
            subtitle={statusWarning}
            data-testid="inspection-status-warning"
          />
        )}

        {reviewing && (
          <ReviewFields
            inspection={inspection}
            structure={structure}
            record={record}
            setReview={setReview}
          />
        )}

        {reopening && (
          <>
            {reviewDetails}
            {reviewComments}
          </>
        )}
        {!reopening && (
          <FieldRow>
            {isPeng ? (
              <FieldBox wide>
                <FieldWithCounter used={byteLength(draft.pengComment)} limit={COMMENT_MAX}>
                  <TextArea
                    id="inspection-edit-peng-comment"
                    data-testid="inspection-edit-peng-comment"
                    className="inspection-record__comment-box"
                    labelText="Inspection review comments"
                    rows={4}
                    value={draft.pengComment}
                    invalid={Boolean(shown.pengComment)}
                    invalidText={shown.pengComment}
                    onChange={(event) =>
                      update((d) => ({ ...d, pengComment: event.target.value }), 'pengComment')
                    }
                    onBlur={() => fields.leave('pengComment')}
                  />
                </FieldWithCounter>
              </FieldBox>
            ) : (
              <ReadOnly
                label="Inspection review comments"
                value={inspection.review.pengComment}
                wide
              />
            )}
          </FieldRow>
        )}
      </Section>
      {history && <StatusHistoryModal inspection={inspection} onClose={() => setHistory(false)} />}
    </RecordCard>
  );
};

/**
 * With Reviewed picked, before saving (INS-02): the structure's load ratings, the reason for the
 * inspection's, and the inspection schedule the review sets.
 */
const ReviewFields: FC<{
  inspection: InspectionDetailResponse;
  structure: StructureDetailResponse | undefined;
  record: RecordForm;
  setReview: <K extends keyof RecordDraft['review']>(
    field: K,
    value: RecordDraft['review'][K],
  ) => void;
}> = ({ inspection, structure, record, setReview }) => {
  const { draft, fields, offeredReasons, routine } = record;
  const { shown } = fields;
  return (
    <div className="inspection-record__review" data-testid="inspection-review-fields">
      <FieldRow>
        <ReadOnly
          label="Design vehicle configuration"
          value={structure ? describe(structure.loadRating.designVehicle) : null}
        />
        <ReadOnly
          label="Design load rating GVW (tonnes)"
          value={structure ? number(structure.loadRating.designLoadRating) : null}
        />
        <ReadOnly
          label="Structure's current load rating"
          value={structure ? number(structure.loadRating.currentRating) : null}
        />
        <ReadOnly label="Posted load rating" value={postedLoadRatingOf(inspection)} />
      </FieldRow>
      <FieldRow>
        <FieldBox>
          <CodeDropdown
            id="review-reasonCode"
            label={requiredFirst('Load rating reason', offeredReasons.length > 0)}
            options={offeredReasons.map((reason) => ({
              code: reason.code,
              description: `${reason.code} - ${reason.description}`,
            }))}
            value={draft.review.reasonCode}
            placeholder="Choose a reason"
            disabled={offeredReasons.length === 0}
            helperText={
              offeredReasons.length === 0 ? 'Enter the load rating to see its reasons.' : undefined
            }
            invalidText={shown.reasonCode}
            onChange={(code) => setReview('reasonCode', code)}
            onBlur={() => fields.leave('reasonCode')}
          />
        </FieldBox>
        <FieldBox>
          <div className="inspection-record__checkbox">
            <Checkbox
              id="review-loadRatingReviewRequired"
              data-testid="review-loadRatingReviewRequired"
              labelText="Load rating review required"
              checked={draft.review.loadRatingReviewRequired}
              onChange={(_, { checked }) => setReview('loadRatingReviewRequired', checked)}
            />
          </div>
        </FieldBox>
      </FieldRow>
      <FieldRow>
        <FieldBox wide>
          <FieldWithCounter used={byteLength(draft.review.reasonComment)} limit={REASON_TEXT_MAX}>
            <TextArea
              id="review-reasonComment"
              data-testid="review-reasonComment"
              className="inspection-record__comment-box"
              labelText={requiredFirst(
                'Load rating reason comment',
                draft.review.reasonCode === OTHER_REASON,
              )}
              rows={3}
              value={draft.review.reasonComment}
              invalid={Boolean(shown.reasonComment)}
              invalidText={shown.reasonComment}
              onChange={(event) => setReview('reasonComment', event.target.value)}
              onBlur={() => fields.leave('reasonComment')}
            />
          </FieldWithCounter>
        </FieldBox>
      </FieldRow>
      <h3 className="inspection-record__subsection">Inspection schedule</h3>
      <FieldRow>
        {/* Frequency and Next inspection share the first column, as the design. */}
        <FieldPair>
          <FieldBox half>
            <CodeDropdown
              id="review-routineFrequencyYears"
              label={requiredFirst('Frequency (years)', true)}
              options={FREQUENCIES.map((count) => ({
                code: String(count),
                description: String(count),
              }))}
              value={draft.review.routineFrequencyYears}
              placeholder="Choose"
              invalidText={shown.routineFrequencyYears}
              onChange={(code) => {
                setReview('routineFrequencyYears', code);
                // As legacy: a new frequency suggests the next routine inspection again.
                if (routine && code) {
                  setReview('nextRoutineDate', suggestedNextDate(inspection.inspectionDate, code));
                }
              }}
              onBlur={() => fields.leave('routineFrequencyYears')}
            />
          </FieldBox>
          {routine ? (
            <FieldBox half>
              <DateField
                id="review-nextRoutineDate"
                // Small, as Frequency beside it.
                size="sm"
                labelText={requiredFirst('Next inspection', true)}
                helperText="yyyy/mm/dd"
                value={draft.review.nextRoutineDate}
                invalidText={shown.nextRoutineDate}
                onChange={(value) => setReview('nextRoutineDate', value)}
                onBlur={() => fields.leave('nextRoutineDate')}
              />
            </FieldBox>
          ) : (
            // Legacy sets it only from a routine inspection's review.
            <ReadOnly label="Next inspection" value="Set by a routine inspection's review" half />
          )}
        </FieldPair>
      </FieldRow>
    </div>
  );
};

export default InspectionTab;
