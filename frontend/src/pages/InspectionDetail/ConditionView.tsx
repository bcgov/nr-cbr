import { ListChecked } from '@carbon/icons-react';
import {
  Dropdown,
  SkeletonText,
  StructuredListBody,
  StructuredListCell,
  StructuredListHead,
  StructuredListRow,
  StructuredListWrapper,
  TextInput,
} from '@carbon/react';

import StringerTable from '@/pages/NewInspection/StringerTable';

import { Empty, RecordCard, RequiredLegend, Section } from './InspectionViews';
import { commentKey } from './recordForm';
import StringerViewTable from './StringerViewTable';

import type { InspectionItem } from './inspectionDetail';
import type { useInspectionRecord } from './useInspectionRecord';
import type {
  BridgePart,
  InspectionFormResponse,
  InspectionQuestion,
  InspectionSubsection,
} from '@/pages/NewInspection/inspectionForm';
import type { ChangeEvent, FC, ReactNode } from 'react';

import {
  NEEDS_COMMENT,
  NUMERIC_QUESTIONS,
  isCommentMessage,
  itemKey,
  type Answer,
} from '@/pages/NewInspection/inspectionRules';

import '@/pages/NewInspection/newInspection.scss';

type RecordForm = ReturnType<typeof useInspectionRecord>;
type Where = { spanId: string | null; pierId: string | null; stringerNumber: number | null };
type Option = { code: string; description: string };

const NOT_ANSWERED: Option = { code: '', description: 'Not answered' };

/** The key a stored answer is found under. */
const storedKey = (subsection: string, question: string, where: Where) =>
  itemKey({
    subsectionCode: subsection,
    questionCode: question,
    spanId: where.spanId === null ? null : Number(where.spanId),
    pierId: where.pierId === null ? null : Number(where.pierId),
    stringerNumber: where.stringerNumber,
  });

const partLabel = (kind: string, part: BridgePart) => `${kind} ${part.number ?? part.id}`;

/** Sentence case for the questions the data still writes in Title Case. */
const sentence = (text: string) =>
  text.replace(/(?<=\s)([A-Z])(?=[a-z])/g, (letter) => letter.toLowerCase());

/** The answer as read: a listed answer's description, or what was typed. */
const answerText = (question: InspectionQuestion, answer: string | null | undefined) => {
  if (!answer) return null;
  return question.answers.find((option) => option.code === answer)?.description ?? answer;
};

/** A part of the structure a group is asked at: the structure itself, a span, or a pier. */
type Block = { where: Where; title: string | null; idPrefix: string };

const blocksOf = (subsection: InspectionSubsection, form: InspectionFormResponse): Block[] => {
  const testId = `condition-${subsection.code}`;
  if (subsection.scope === 'SPAN') {
    return form.spans.map((span) => ({
      where: { spanId: span.id, pierId: null, stringerNumber: null },
      title: partLabel('Span', span),
      idPrefix: `${testId}-span-${span.id}`,
    }));
  }
  if (subsection.scope === 'PIER') {
    return form.piers.map((pier) => ({
      where: { spanId: null, pierId: pier.id, stringerNumber: null },
      title: partLabel('Pier', pier),
      idPrefix: `${testId}-pier-${pier.id}`,
    }));
  }
  return [
    { where: { spanId: null, pierId: null, stringerNumber: null }, title: null, idPrefix: testId },
  ];
};

const noParts = (subsection: InspectionSubsection) =>
  subsection.scope === 'SPAN'
    ? 'This bridge has no spans recorded.'
    : 'This bridge has no piers recorded.';

/** A question's answer before anything is entered: where it is asked, nothing chosen. */
const emptyAnswer = (
  subsection: InspectionSubsection,
  question: InspectionQuestion,
  where: Where,
): Answer => ({
  subsectionCode: subsection.code,
  questionCode: question.code,
  spanId: where.spanId === null ? null : Number(where.spanId),
  pierId: where.pierId === null ? null : Number(where.pierId),
  stringerNumber: where.stringerNumber,
  answer: '',
  comment: '',
});

/**
 * The messages shown under a row's condition and its comment. A server message about the comment
 * comes under the answer's key: it goes under the comment.
 */
const messagesOf = (shown: Record<string, string | undefined>, key: string) => {
  const serverComment = Boolean(shown[key]) && isCommentMessage(shown[key] as string);
  return {
    answerMessage: serverComment ? undefined : shown[key],
    commentMessage: shown[commentKey(key)] ?? (serverComment ? shown[key] : undefined),
  };
};

/**
 * The comment's label: shown only when required ("* Comment", INS-09c), and read by a screen
 * reader as "{question} comment" either way.
 */
const commentLabel = (question: string, required: boolean): ReactNode =>
  required ? (
    <span>
      <span className="required-asterisk" aria-hidden="true">
        *{' '}
      </span>
      <span className="cds--visually-hidden">{question}</span> Comment
    </span>
  ) : (
    `${question} comment`
  );

/** One question, edited: its wording, its condition (or a typed value), and its comment. */
const ConditionRow: FC<{
  subsection: InspectionSubsection;
  question: InspectionQuestion;
  where: Where;
  record: RecordForm;
}> = ({ subsection, question, where, record }) => {
  const { draft, update, fields } = record;
  const key = storedKey(subsection.code, question.code, where);
  const current = draft.answers[key] ?? emptyAnswer(subsection, question, where);
  const set = (change: Partial<Answer>, field: string) =>
    update((d) => ({ ...d, answers: { ...d.answers, [key]: { ...current, ...change } } }), field);
  const { answerMessage, commentMessage } = messagesOf(fields.shown, key);
  const commentRequired = NEEDS_COMMENT.has(current.answer);
  const label = sentence(question.description);
  const id = key.replaceAll('.', '-');
  const options = [NOT_ANSWERED, ...question.answers];
  return (
    // Poor or Unrated: the comment gets its visible "* Comment" label (INS-09c), and the question
    // and condition move down to stay level with its field.
    <div
      className={`inspection-record__condition-row${
        commentRequired ? ' inspection-record__condition-row--labelled' : ''
      }`}
      data-testid={id}
    >
      <span className="inspection-record__question">{label}</span>
      <div className="inspection-record__condition" onBlur={() => fields.leave(key)}>
        {question.answers.length > 0 ? (
          <Dropdown
            id={`${id}-answer`}
            data-testid={`${id}-answer`}
            size="sm"
            titleText={`${label} condition`}
            hideLabel
            label="Not answered"
            // "Not answered" reads as a placeholder until a condition is chosen.
            className={current.answer ? undefined : 'dropdown--placeholder'}
            items={options}
            itemToString={(item: Option | null) => item?.description ?? ''}
            selectedItem={
              current.answer
                ? (question.answers.find((option) => option.code === current.answer) ?? null)
                : null
            }
            invalid={Boolean(answerMessage)}
            invalidText={answerMessage}
            onChange={({ selectedItem }: { selectedItem: Option | null }) =>
              set({ answer: selectedItem?.code ?? '' }, key)
            }
          />
        ) : (
          <TextInput
            id={`${id}-answer`}
            data-testid={`${id}-answer`}
            size="sm"
            labelText={`${label} value`}
            hideLabel
            maxLength={255}
            inputMode={NUMERIC_QUESTIONS.has(question.code) ? 'decimal' : undefined}
            helperText={
              question.code === 'PLR' ? 'Enter 0 if the sign is missing, if required.' : undefined
            }
            value={current.answer}
            invalid={Boolean(answerMessage)}
            invalidText={answerMessage}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              set({ answer: event.target.value }, key)
            }
          />
        )}
      </div>
      <div className="inspection-record__comment">
        <TextInput
          id={`${id}-comment`}
          data-testid={`${id}-comment`}
          size="sm"
          labelText={commentLabel(label, commentRequired)}
          hideLabel={!commentRequired}
          value={current.comment}
          invalid={Boolean(commentMessage)}
          invalidText={commentMessage}
          onChange={(event: ChangeEvent<HTMLInputElement>) =>
            set({ comment: event.target.value }, commentKey(key))
          }
          onBlur={() => fields.leave(commentKey(key))}
        />
      </div>
    </div>
  );
};

/** The column headers over a section's (or span's) rows. */
const ColumnHeaders: FC = () => (
  <div className="inspection-record__condition-head" aria-hidden="true">
    <span />
    <span>Condition</span>
    <span>Comment</span>
  </div>
);

/** One question group, edited: its rows, at each span or pier, and its stringers. */
const EditedSection: FC<{
  subsection: InspectionSubsection;
  form: InspectionFormResponse;
  record: RecordForm;
}> = ({ subsection, form, record }) => {
  const groupQuestions = subsection.questions.filter((question) => !question.perStringer);
  const stringerQuestions = subsection.questions.filter((question) => question.perStringer);
  const blocks = blocksOf(subsection, form);
  const body = (block: Block) => (
    <>
      {groupQuestions.length > 0 && (
        <>
          <ColumnHeaders />
          {groupQuestions.map((question) => (
            <ConditionRow
              key={question.code}
              subsection={subsection}
              question={question}
              where={block.where}
              record={record}
            />
          ))}
        </>
      )}
      {stringerQuestions.length > 0 && (
        <StringerTable
          subsectionCode={subsection.code}
          questions={stringerQuestions}
          where={{
            spanId: block.where.spanId === null ? null : Number(block.where.spanId),
            pierId: block.where.pierId === null ? null : Number(block.where.pierId),
          }}
          answers={record.draft.answers}
          onAnswer={(answer) =>
            record.update((d) => ({ ...d, answers: { ...d.answers, [itemKey(answer)]: answer } }))
          }
          idPrefix={block.idPrefix}
        />
      )}
    </>
  );
  return (
    <Section
      title={subsection.description}
      icon={ListChecked}
      testId={`condition-${subsection.code}`}
      listLike
    >
      {blocks.length === 0 && <p className="structure-detail__empty">{noParts(subsection)}</p>}
      {blocks.map((block) =>
        block.title === null ? (
          <div key={block.idPrefix}>{body(block)}</div>
        ) : (
          <section
            key={block.idPrefix}
            className="inspection-record__part"
            data-testid={block.idPrefix}
          >
            <h3 className="inspection-record__subsection">{block.title}</h3>
            {body(block)}
          </section>
        ),
      )}
    </Section>
  );
};

/** A read-only list of questions, conditions and comments (INS-09f). */
const ReadList: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <StructuredListWrapper
    isFlush
    className="inspection-record__read-list"
    aria-label={label}
    selection={false}
  >
    <StructuredListHead>
      <StructuredListRow head>
        <StructuredListCell head>
          <span className="cds--visually-hidden">Item</span>
        </StructuredListCell>
        <StructuredListCell head>Condition</StructuredListCell>
        <StructuredListCell head>Comment</StructuredListCell>
      </StructuredListRow>
    </StructuredListHead>
    <StructuredListBody>{children}</StructuredListBody>
  </StructuredListWrapper>
);

const ReadRow: FC<{
  question: string;
  answer: string | null;
  comment: string | null;
  testId: string;
}> = ({ question, answer, comment, testId }) => (
  <StructuredListRow data-testid={testId}>
    <StructuredListCell>
      <span role="rowheader" className="inspection-record__question">
        {question}
      </span>
    </StructuredListCell>
    <StructuredListCell>{answer || <Empty hidden="Not answered" />}</StructuredListCell>
    <StructuredListCell className="inspection-detail__comment">
      {comment || <Empty hidden="No comment" />}
    </StructuredListCell>
  </StructuredListRow>
);

/** One question group, read only. */
const ReadSection: FC<{
  subsection: InspectionSubsection;
  form: InspectionFormResponse;
  items: InspectionItem[];
  answers: Map<string, InspectionItem>;
}> = ({ subsection, form, items, answers }) => {
  const groupQuestions = subsection.questions.filter((question) => !question.perStringer);
  const stringerQuestions = subsection.questions.filter((question) => question.perStringer);
  const blocks = blocksOf(subsection, form);
  const rows = (questions: InspectionQuestion[], where: Where) => (
    <ReadList label={subsection.description}>
      {questions.map((question) => {
        const item = answers.get(storedKey(subsection.code, question.code, where));
        return (
          <ReadRow
            key={question.code}
            testId={`answer-${question.code}`}
            question={sentence(question.description)}
            answer={answerText(question, item?.answer)}
            comment={item?.comment ?? null}
          />
        );
      })}
    </ReadList>
  );
  const stringersOf = (spanId: string | null) =>
    [
      ...new Set(
        items
          .filter(
            (item) =>
              item.subsectionCode === subsection.code &&
              item.spanId === spanId &&
              item.stringerNumber !== null,
          )
          .map((item) => item.stringerNumber as number),
      ),
    ].sort((a, b) => a - b);
  const body = (block: Block) => (
    <>
      {groupQuestions.length > 0 && rows(groupQuestions, block.where)}
      {stringerQuestions.length > 0 && (
        <StringerViewTable
          questions={stringerQuestions}
          stringers={stringersOf(block.where.spanId)}
          itemOf={(questionCode, stringerNumber) =>
            answers.get(
              storedKey(subsection.code, questionCode, { ...block.where, stringerNumber }),
            )
          }
          details={(stringerNumber) => rows(stringerQuestions, { ...block.where, stringerNumber })}
          idPrefix={block.idPrefix}
        />
      )}
    </>
  );
  return (
    <Section
      title={subsection.description}
      icon={ListChecked}
      testId={`condition-${subsection.code}`}
      listLike
    >
      <div className="inspection-record__read-section">
        {blocks.length === 0 && <p className="structure-detail__empty">{noParts(subsection)}</p>}
        {blocks.map((block) =>
          block.title === null ? (
            <div key={block.idPrefix}>{body(block)}</div>
          ) : (
            <section
              key={block.idPrefix}
              className="inspection-record__part"
              data-testid={block.idPrefix}
            >
              <h3 className="inspection-record__subsection">{block.title}</h3>
              {body(block)}
            </section>
          ),
        )}
      </div>
    </Section>
  );
};

/** Whether an answer is to a question the structure is still asked, where it has the part. */
const isAsked = (item: InspectionItem, form: InspectionFormResponse): boolean => {
  const subsection = form.subsections.find((each) => each.code === item.subsectionCode);
  const question = subsection?.questions.find((each) => each.code === item.questionCode);
  if (!subsection || !question) return false;
  const spanOk =
    subsection.scope === 'SPAN'
      ? form.spans.some((span) => span.id === item.spanId)
      : item.spanId === null;
  const pierOk =
    subsection.scope === 'PIER'
      ? form.piers.some((pier) => pier.id === item.pierId)
      : item.pierId === null;
  return spanOk && pierOk && question.perStringer === (item.stringerNumber !== null);
};

/**
 * The Condition tab: one card, every question group the structure is asked as a section in the
 * form's order, spans and piers stacked inside it. Edited in place and saved by Save inspection;
 * read only once Reviewed. Answers to questions the structure is no longer asked are listed last,
 * so nothing recorded is hidden.
 */
const ConditionView: FC<{
  form: InspectionFormResponse | undefined;
  loading: boolean;
  items: InspectionItem[];
  editable: boolean;
  record: RecordForm;
}> = ({ form, loading, items, editable, record }) => {
  if (loading || !form) {
    return (
      <RecordCard testId="condition-empty">
        {loading ? (
          <SkeletonText paragraph lineCount={6} />
        ) : (
          <p className="structure-detail__empty">The questions could not be loaded.</p>
        )}
      </RecordCard>
    );
  }
  const answers = new Map(
    items.map((item) => [storedKey(item.subsectionCode, item.questionCode, item), item]),
  );
  const others = items.filter((item) => !isAsked(item, form));
  if (form.subsections.length === 0 && others.length === 0) {
    return (
      <RecordCard testId="condition-empty">
        <p className="structure-detail__empty">This structure has no inspection questions.</p>
      </RecordCard>
    );
  }
  return (
    <RecordCard
      testId="condition-card"
      className={editable ? undefined : 'inspection-record__card--read-condition'}
    >
      {editable && (
        <>
          <RequiredLegend />
          <p className="inspection-record__hint">
            A comment is needed for any condition of Poor or Unrated.
          </p>
        </>
      )}
      {form.subsections.map((subsection) =>
        editable ? (
          <EditedSection
            key={subsection.code}
            subsection={subsection}
            form={form}
            record={record}
          />
        ) : (
          <ReadSection
            key={subsection.code}
            subsection={subsection}
            form={form}
            items={items}
            answers={answers}
          />
        ),
      )}
      {others.length > 0 && (
        <Section
          title="Other recorded answers"
          icon={ListChecked}
          testId="condition-other"
          listLike
        >
          <p className="inspection-record__hint">
            Answers to questions this structure is no longer asked, by their codes.
          </p>
          <ReadList label="Other recorded answers">
            {others.map((item) => (
              <ReadRow
                key={storedKey(item.subsectionCode, item.questionCode, item)}
                testId={`other-${item.subsectionCode}-${item.questionCode}`}
                question={[
                  item.subsectionCode,
                  item.questionCode,
                  item.stringerNumber === null ? null : `stringer ${item.stringerNumber}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                answer={item.answer}
                comment={item.comment}
              />
            ))}
          </ReadList>
        </Section>
      )}
    </RecordCard>
  );
};

export default ConditionView;
