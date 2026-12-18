import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { REVIEWED } from './inspectionEditRules';
import {
  ACCEPTANCE_FIELDS,
  countsOf,
  draftOf,
  isDirty,
  recordErrorsOf,
  toRecordRequest,
  type RecordDraft,
} from './recordForm';
import { reasonsFor, suggestedNextDate, toRating } from './reviewRules';

import type { InspectionDetailResponse, InspectionReviewRequest } from './inspectionDetail';
import type { InspectionFormResponse } from '@/pages/NewInspection/inspectionForm';
import type { StructureDetailResponse } from '@/pages/StructureDetail/structureResponse';

import { useLoadRatingCodes } from '@/hooks/useConfiguration';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { useSaveInspectionRecord, useUpdateInspection } from '@/hooks/useInspectionSearch';
import { useStructureInspectionSchedule } from '@/hooks/useStructureSearch';
import { toIso } from '@/pages/StructureDetail/dateBox';
import { apiErrorMessage, apiFieldErrors } from '@/utils/apiError';

const ROUTINE = 'ROUT';

/** The record's header-row notification after a save: success, or why nothing was saved. */
export type Feedback =
  { kind: 'success'; title: string } | { kind: 'error'; title: string; subtitle: string } | null;

type Args = {
  inspection: InspectionDetailResponse;
  structure: StructureDetailResponse | undefined;
  form: InspectionFormResponse | undefined;
};

/**
 * The inspection record's one form: every field Save inspection saves, across the Inspection,
 * Condition and Hydraulic hazards tabs, kept while tabs change; their rules, the errors shown, and
 * Save inspection itself — the record, or with Reviewed picked the acceptance dialog first.
 */
export const useInspectionRecord = ({ inspection, structure, form }: Args) => {
  const [baseline, setBaseline] = useState(() => draftOf(inspection));
  const [draft, setDraft] = useState(baseline);
  /** After a save, the next inspection the server sends becomes the form's again. */
  const resync = useRef(false);
  /**
   * The inspection as last rendered. The save hooks wait for the re-read before this hook's own
   * success handler runs, so by then the fresh inspection is usually here already — and no later
   * one comes to trigger the resync. Without this, the form kept the old baseline after every save
   * and thought itself unsaved (the leave prompt after a Review).
   */
  const latest = useRef(inspection);
  latest.current = inspection;
  const [feedback, setFeedback] = useState<Feedback>(null);
  /** A save was refused: the tab counts and the banner stay until the next good save. */
  const [failed, setFailed] = useState(false);
  const [accepting, setAccepting] = useState(false);

  const save = useSaveInspectionRecord(inspection.id);
  const reopen = useUpdateInspection(inspection.id);
  const codes = useLoadRatingCodes();
  const reviewing = draft.card.statusCode === REVIEWED && inspection.status.code !== REVIEWED;
  const schedule = useStructureInspectionSchedule(inspection.structureId ?? undefined, reviewing);

  useEffect(() => {
    if (!resync.current) return;
    resync.current = false;
    const fresh = draftOf(inspection);
    setBaseline(fresh);
    setDraft(fresh);
  }, [inspection]);

  const routine = inspection.type.code === ROUTINE;
  const currentRating = structure?.loadRating.currentRating ?? null;
  const rating = toRating(draft.loadRating);
  const offeredReasons = useMemo(
    () => reasonsFor(codes.data?.reasons ?? [], rating, currentRating),
    [codes.data, rating, currentRating],
  );
  const subsections = useMemo(() => form?.subsections ?? [], [form]);
  const errors = recordErrorsOf(draft, { inspection, subsections, offeredReasons, routine });
  const serverErrors = {
    ...apiFieldErrors(save.error),
    ...apiFieldErrors(reopen.error),
  } as Record<string, string>;
  const fields = useFieldErrors<string>(errors, serverErrors);
  const pageShown = Object.fromEntries(
    Object.entries(fields.shown).filter(([field]) => !ACCEPTANCE_FIELDS.has(field)),
  );
  const counts = countsOf(pageShown);
  const dirty = isDirty(draft, baseline);

  /** Picking Reviewed suggests the review's schedule, as legacy's dialog did. */
  useEffect(() => {
    if (!reviewing || schedule.isPending) return;
    setDraft((current) => {
      if (current.review.routineFrequencyYears) return current;
      const years = schedule.data?.routineFrequencyYears;
      const text = years === null || years === undefined ? '' : String(years);
      return {
        ...current,
        loadRating: current.loadRating || (currentRating === null ? '' : String(currentRating)),
        review: {
          ...current.review,
          routineFrequencyYears: text,
          nextRoutineDate: suggestedNextDate(inspection.inspectionDate, text),
          loadRatingReviewRequired: structure?.loadRating.reviewRequired ?? false,
        },
      };
    });
  }, [reviewing, schedule.isPending, schedule.data, currentRating, inspection, structure]);

  const update = useCallback(
    (change: (current: RecordDraft) => RecordDraft, field?: string) => {
      setDraft(change);
      if (field) fields.change(field);
    },
    [fields],
  );

  /**
   * After a good save: the inspection as the server now has it becomes the form's — at once when it
   * has been read again already (`sentWith` is what the save was made from), else when it arrives.
   */
  const settle = (title: string, sentWith: InspectionDetailResponse) => {
    if (latest.current === sentWith) {
      resync.current = true;
    } else {
      const fresh = draftOf(latest.current);
      setBaseline(fresh);
      setDraft(fresh);
    }
    setFailed(false);
    setAccepting(false);
    setFeedback({ kind: 'success', title });
  };

  /** A refusal: field by field when the server names fields, else why, in the banner. */
  const refused = (error: unknown) => {
    setAccepting(false);
    const named = Object.keys(apiFieldErrors(error)).filter((key) => !ACCEPTANCE_FIELDS.has(key));
    if (named.length > 0) {
      setFailed(true);
      setFeedback(null);
      return;
    }
    setFeedback({
      kind: 'error',
      title: 'Cannot save yet.',
      subtitle: apiErrorMessage(error, 'Try again, or contact support if this continues.'),
    });
  };

  /**
   * Save inspection. Answers whether it was refused before sending — the page then moves focus to
   * the first field in error.
   */
  const submit = (): 'invalid' | 'sent' | 'accepting' => {
    if (!fields.submit()) {
      setFailed(true);
      setFeedback(null);
      return 'invalid';
    }
    if (reviewing) {
      setAccepting(true);
      return 'accepting';
    }
    setFeedback(null);
    const sentWith = inspection;
    save.mutate(toRecordRequest(draft, inspection, subsections), {
      onSuccess: () => settle('Inspection saved.', sentWith),
      onError: refused,
    });
    return 'sent';
  };

  /** The acceptance dialog's Accept: the record at the status it has, then the review. */
  const accept = (check: {
    checkLevelCode: string;
    checkerInitials: string;
    checkDate: string;
  }) => {
    const review: InspectionReviewRequest = {
      loadRating: rating as number,
      reasonCode: draft.review.reasonCode,
      reasonComment: draft.review.reasonComment,
      nextRoutineDate: routine ? toIso(draft.review.nextRoutineDate) : null,
      routineFrequencyYears: Number(draft.review.routineFrequencyYears),
      loadRatingReviewRequired: draft.review.loadRatingReviewRequired,
      checkLevelCode: check.checkLevelCode,
      checkerInitials: check.checkerInitials,
      checkDate: toIso(check.checkDate),
    };
    const sentWith = inspection;
    save.mutate(
      { ...toRecordRequest(draft, inspection, subsections), review },
      {
        onSuccess: () => settle('Inspection reviewed', sentWith),
        onError: (error) => {
          const named = Object.keys(apiFieldErrors(error));
          // The dialog's own fields show their refusals in it; it stays open for them.
          if (named.length > 0 && named.every((key) => ACCEPTANCE_FIELDS.has(key))) return;
          refused(error);
        },
      },
    );
  };

  /** Change status, on a Reviewed inspection: only the status, back to In Progress or Submitted. */
  const saveReopened = (onDone: () => void) => {
    // Only the status moves, so the rest — which an old inspection may lack — is not checked.
    const sentWith = inspection;
    reopen.mutate(
      { ...toRecordRequest(draft, inspection, subsections).inspection },
      {
        onSuccess: () => {
          settle('Inspection saved.', sentWith);
          onDone();
        },
        onError: refused,
      },
    );
  };

  /** Cancel, once confirmed: back to what is stored. */
  const discard = () => {
    setDraft(baseline);
    setFailed(false);
    setFeedback(null);
    save.reset();
    reopen.reset();
  };

  return {
    draft,
    update,
    /** Every error the record has now, shown or not. */
    errors: errors as Record<string, string | undefined>,
    fields: { ...fields, shown: pageShown, all: fields.shown },
    counts,
    failed,
    dirty,
    reviewing,
    routine,
    offeredReasons,
    subsections,
    feedback,
    clearFeedback: () => setFeedback(null),
    accepting,
    closeAcceptance: () => setAccepting(false),
    pending: save.isPending || reopen.isPending,
    submit,
    accept,
    saveReopened,
    discard,
  };
};
