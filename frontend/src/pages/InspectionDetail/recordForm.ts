import { DateTime } from 'luxon';

import { valuesOf as hazardValuesOf } from './hazardsRules';
import { cardErrorsOf, valuesOf as cardValuesOf, REVIEWED } from './inspectionEditRules';
import { reviewErrorsOf, toRating } from './reviewRules';

import type { InspectionDetailResponse, InspectionRecordRequest } from './inspectionDetail';
import type {
  InspectionFormResponse,
  InspectionSubsection,
} from '@/pages/NewInspection/inspectionForm';

import {
  COMMENT_MAX,
  NAME_MAX,
  NEEDS_COMMENT,
  NUMERIC_QUESTIONS,
  TEXT_MAX,
  isNumber,
  itemKey,
  toMetres,
  type Answers,
  type HazardValues,
  type InspectionValues,
} from '@/pages/NewInspection/inspectionRules';
import { fromCalendar, toIso } from '@/pages/StructureDetail/dateBox';
import { byteLength, overLimitError } from '@/utils/textLimits';

/** The record's tabs that Save inspection saves — where a field's error is counted. */
export type RecordTab = 'inspection' | 'condition' | 'hazards';

export const RECORD_TAB_LABELS: Record<RecordTab, string> = {
  inspection: 'Inspection',
  condition: 'Condition',
  hazards: 'Hydraulic hazards',
};

/** The review's fields on the Inspection tab, shown once Reviewed is picked (INS-02). */
export type ReviewDraft = {
  reasonCode: string;
  reasonComment: string;
  loadRatingReviewRequired: boolean;
  routineFrequencyYears: string;
  nextRoutineDate: string;
};

/** Everything Save inspection saves, as typed. */
export type RecordDraft = {
  card: InspectionValues;
  pengComment: string;
  loadRating: string;
  review: ReviewDraft;
  answers: Answers;
  hazards: HazardValues;
};

const id = (value: string | null) => (value === null ? null : Number(value));

/** The stored answers, every group's, as the form keeps them. */
const answersOf = (inspection: InspectionDetailResponse): Answers =>
  Object.fromEntries(
    inspection.items.map((item) => {
      const answer = {
        subsectionCode: item.subsectionCode,
        questionCode: item.questionCode,
        spanId: id(item.spanId),
        pierId: id(item.pierId),
        stringerNumber: item.stringerNumber,
        answer: item.answer ?? '',
        comment: item.comment ?? '',
      };
      return [itemKey(answer), answer];
    }),
  );

/** The stored record, as the page's fields hold it. */
export const draftOf = (inspection: InspectionDetailResponse): RecordDraft => ({
  card: cardValuesOf(inspection),
  pengComment: inspection.review.pengComment ?? '',
  loadRating: inspection.review.loadRating === null ? '' : String(inspection.review.loadRating),
  review: {
    reasonCode: inspection.review.loadRatingReason.code ?? '',
    reasonComment: inspection.review.loadRatingReasonComment ?? '',
    loadRatingReviewRequired: false,
    routineFrequencyYears: '',
    nextRoutineDate: '',
  },
  answers: answersOf(inspection),
  hazards: hazardValuesOf(inspection),
});

/** The answers worth comparing: an empty one is no answer, whether it was ever touched or not. */
const kept = (answers: Answers) =>
  Object.fromEntries(
    Object.entries(answers)
      .filter(([, entry]) => entry.answer.trim() || entry.comment.trim())
      .sort(([a], [b]) => a.localeCompare(b)),
  );

/** Whether the draft differs from what is stored. */
export const isDirty = (draft: RecordDraft, baseline: RecordDraft): boolean =>
  JSON.stringify({ ...draft, answers: kept(draft.answers) }) !==
  JSON.stringify({ ...baseline, answers: kept(baseline.answers) });

/** The hazards' fields, and the limit above which legacy warned. */
export const MEASUREMENTS: { field: keyof HazardValues; label: string; limit: number }[] = [
  { field: 'presentWaterDepth', label: 'Estimated present water level depth (m)', limit: 20 },
  { field: 'presentWaterWidth', label: 'Estimated present water level width (m)', limit: 350 },
  { field: 'highWaterClearance', label: 'Estimated high water level clearance (m)', limit: 100 },
];

const HAZARD_FIELDS = new Set(['presentWaterDepth', 'presentWaterWidth', 'highWaterClearance']);
HAZARD_FIELDS.add('hazardComment');
/** The acceptance dialog's own fields: their refusals show there, not on the page. */
export const ACCEPTANCE_FIELDS = new Set(['checkLevelCode', 'checkerInitials', 'checkDate']);

/** The tab a field's error is counted on. */
export const tabOf = (field: string): RecordTab => {
  if (field.startsWith('items.')) return 'condition';
  if (HAZARD_FIELDS.has(field)) return 'hazards';
  return 'inspection';
};

/** An answer's comment is refused under its own key, so the message sits under the comment box. */
export const commentKey = (key: string) => `${key}.comment`;

/** The Hydraulic hazards tab's rules: the format of each measurement, and the comment's length. */
export const hazardErrorsOf = (values: HazardValues): Record<string, string | undefined> => {
  const errors: Record<string, string | undefined> = {};
  for (const { field } of MEASUREMENTS) {
    if (Number.isNaN(toMetres(values[field] as string))) {
      errors[field] = 'Enter 0 to 99999.9, with up to 1 decimal place.';
    }
  }
  errors.hazardComment = overLimitError(values.hazardComment, TEXT_MAX) || undefined;
  return errors;
};

/** Above legacy's limits: a warning as typed, never stopping the save. */
export const hazardWarningsOf = (values: HazardValues): Record<string, string | undefined> => {
  const warnings: Record<string, string | undefined> = {};
  for (const { field, limit } of MEASUREMENTS) {
    const value = toMetres(values[field] as string);
    if (value !== null && !Number.isNaN(value) && value > limit) {
      warnings[field] = `Value is more than ${limit} m. Check that it is correct.`;
    }
  }
  return warnings;
};

/**
 * The Condition tab's rules, one pattern for every group: Poor or Unrated needs a comment, a
 * comment needs a condition, a number where one is asked, and the columns' lengths. Messages about
 * the comment are keyed {@link commentKey}.
 */
export const conditionErrorsOf = (
  answers: Answers,
  subsections: InspectionSubsection[],
): Record<string, string | undefined> => {
  const errors: Record<string, string | undefined> = {};
  for (const [key, entry] of Object.entries(answers)) {
    const question = subsections
      .find((each) => each.code === entry.subsectionCode)
      ?.questions.find((each) => each.code === entry.questionCode);
    const answer = entry.answer.trim();
    const comment = entry.comment.trim();
    if (!answer && comment) errors[key] = 'Choose a condition for this comment.';
    else if (answer && NUMERIC_QUESTIONS.has(entry.questionCode) && !isNumber(answer)) {
      errors[key] = 'Enter a number.';
    } else if (question?.answers.length === 0 && byteLength(answer) > NAME_MAX) {
      errors[key] = `Can be at most ${NAME_MAX} characters.`;
    }
    if (NEEDS_COMMENT.has(answer) && !comment) errors[commentKey(key)] = 'Comment is required.';
    else if (byteLength(comment) > TEXT_MAX) {
      errors[commentKey(key)] = `Comment can be at most ${TEXT_MAX} characters.`;
    }
  }
  return errors;
};

/** Context the Inspection tab's rules need beyond the draft. */
export type RecordContext = {
  inspection: InspectionDetailResponse;
  subsections: InspectionSubsection[];
  /** The load rating reasons that fit the rating typed — the review's list. */
  offeredReasons: { code: string; description: string; deltas: string[] }[];
  routine: boolean;
};

/** The labels the shared rules name in Title Case, as this record's sentence-case labels read. */
const LABELS: [string, string][] = [
  ['Inspection Report Status', 'Report status'],
  ['Date of Inspection', 'Date of inspection'],
  ['Inspector Name', 'Inspector name'],
  ['Inspection Company Name', 'Inspection company name'],
  ['Cost of Inspection', 'Cost of inspection'],
  ['Detailed Inspection Recommended', 'Detailed inspection recommended'],
  ['Load Rating Reason Comment', 'Load rating reason comment'],
  ['Load Rating Reason', 'Load rating reason'],
  ['Current Load Rating', 'Load rating'],
  ['Next Planned Inspection Date', 'Next inspection'],
];

const sentenceCase = (message: string | undefined) =>
  message && LABELS.reduce((text, [from, to]) => text.replaceAll(from, to), message);

/** Every error in the record, by field, on every tab. */
export const recordErrorsOf = (
  draft: RecordDraft,
  { inspection, subsections, offeredReasons, routine }: RecordContext,
): Record<string, string | undefined> => {
  const errors: Record<string, string | undefined> = {
    ...cardErrorsOf(draft.card, inspection),
    ...conditionErrorsOf(draft.answers, subsections),
    ...hazardErrorsOf(draft.hazards),
  };
  errors.inspectionComment = overLimitError(draft.card.inspectionComment, COMMENT_MAX) || undefined;
  errors.pengComment = overLimitError(draft.pengComment, COMMENT_MAX) || undefined;
  const rating = toRating(draft.loadRating);
  if (rating !== null && Number.isNaN(rating)) {
    errors.loadRating = 'Enter a whole number from 0 to 999999.';
  }
  if (draft.card.statusCode === REVIEWED) {
    const review = reviewErrorsOf(
      { loadRating: draft.loadRating, ...draft.review },
      offeredReasons,
      routine,
    );
    Object.assign(errors, {
      loadRating:
        review.loadRating && (rating === null ? 'Load rating is required.' : review.loadRating),
      reasonCode: review.reasonCode,
      reasonComment: review.reasonComment,
      routineFrequencyYears: review.routineFrequencyYears && 'Frequency is required.',
      nextRoutineDate: review.nextRoutineDate,
    });
  }
  return Object.fromEntries(
    Object.entries(errors).map(([field, message]) => [field, sentenceCase(message)]),
  );
};

/** How many fields are in error on each tab, from the errors shown. */
export const countsOf = (shown: Record<string, string | undefined>): Record<RecordTab, number> => {
  const counts: Record<RecordTab, number> = { inspection: 0, condition: 0, hazards: 0 };
  for (const [field, message] of Object.entries(shown)) {
    if (message && !ACCEPTANCE_FIELDS.has(field)) counts[tabOf(field)] += 1;
  }
  return counts;
};

/** "Check 3 fields in the Condition and Hydraulic hazards tabs." */
export const saveErrorMessage = (counts: Record<RecordTab, number>): string => {
  const tabs = (Object.keys(counts) as RecordTab[]).filter((tab) => counts[tab] > 0);
  const total = tabs.reduce((sum, tab) => sum + counts[tab], 0);
  const names = tabs.map((tab) => RECORD_TAB_LABELS[tab]);
  const listed =
    names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `Check ${total} ${total === 1 ? 'field' : 'fields'} in the ${listed} ${
    tabs.length === 1 ? 'tab' : 'tabs'
  }.`;
};

/** Typed metres as the server takes them. */
const metres = (typed: string) => toMetres(typed);

/** The draft as Save inspection sends it; with Reviewed picked, at the status it has. */
export const toRecordRequest = (
  draft: RecordDraft,
  inspection: InspectionDetailResponse,
  subsections: InspectionSubsection[],
): InspectionRecordRequest => {
  const asked = new Set(subsections.map((each) => each.code));
  const { card, hazards } = draft;
  const status = card.statusCode === REVIEWED ? (inspection.status.code ?? 'PRO') : card.statusCode;
  const rating = toRating(draft.loadRating);
  return {
    inspection: {
      statusCode: status,
      inspectionDate: card.inspectionDate.trim() ? toIso(card.inspectionDate) : null,
      inspectorName: card.inspectorName,
      inspectorCompanyName: card.inspectorCompanyName,
      cost: card.cost.trim() ? Number(card.cost.trim()) : null,
      professionalInspectionRequired: card.professionalInspectionRequired,
    },
    inspectionComment: card.inspectionComment,
    pengComment: draft.pengComment,
    loadRating: rating === null || Number.isNaN(rating) ? null : rating,
    // Every asked group's answers; a group the structure is no longer asked is left as stored.
    condition: Object.values(draft.answers).filter(
      (entry) => asked.has(entry.subsectionCode) && (entry.answer.trim() || entry.comment.trim()),
    ),
    hazards: {
      presentWaterDepth: metres(hazards.presentWaterDepth),
      presentWaterWidth: metres(hazards.presentWaterWidth),
      highWaterClearance: metres(hazards.highWaterClearance),
      highWater: hazards.highWater,
      debris: hazards.debris,
      scour: hazards.scour,
      ice: hazards.ice,
      aggradation: hazards.aggradation,
      comment: hazards.hazardComment,
    },
    review: null,
  };
};

/** The form's answers to the questions it is asked, for a check that none is lost. */
export const askedSubsections = (form: InspectionFormResponse | undefined) =>
  form?.subsections ?? [];

/** Today, as the date fields hold it, in the user's own day. */
export const todayBox = () => fromCalendar(new Date());

/** A status change's time: `2026/12/04 4:28 PM`. */
export const historyTime = (value: string | null): string => {
  if (!value) return '';
  const time = DateTime.fromISO(value.trim());
  return time.isValid ? time.toFormat('yyyy/MM/dd h:mm a') : value;
};
