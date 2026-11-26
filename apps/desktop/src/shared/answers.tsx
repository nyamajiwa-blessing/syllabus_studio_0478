import type { AnswerPart, Question, QuestionResponse } from '@ss/question-engine';
import { DataTable } from './DataTable';

const SINGLE: AnswerPart = { id: 'answer', label: 'Your answer', kind: 'text' };

export function partsOf(q: Question): AnswerPart[] {
  return q.parts ?? [SINGLE];
}

/** What to pass to a generator's mark(): one string, or one per part. */
export function toResponse(q: Question, values: Record<string, string>): QuestionResponse {
  return q.parts ? values : (values.answer ?? '');
}

export function hasAnswer(q: Question, values: Record<string, string>): boolean {
  return partsOf(q).some((p) => (values[p.id] ?? '').trim() !== '');
}

/** The correct answer, from the mark scheme, for showing after marking. */
export function modelAnswer(q: Question): string {
  return q.markScheme.map((m) => (q.parts ? `${partsOf(q).find((p) => p.id === m.id)?.label ?? m.id}: ${m.description}` : m.description)).join('; ');
}

/** Answer boxes for a question: a text box, or one box (or set of choices) per part. */
export function AnswerInputs({
  question,
  values,
  onChange,
  disabled,
  idPrefix = 'answer',
}: {
  question: Question;
  values: Record<string, string>;
  onChange(values: Record<string, string>): void;
  disabled?: boolean;
  idPrefix?: string;
}) {
  const parts = partsOf(question);
  // Many choice parts sharing long options (e.g. putting steps in order): dropdowns, not a wall of radio buttons.
  const asSelect = parts.filter((p) => p.kind === 'choice').length > 2;
  return (
    <div className="flex flex-col gap-3">
      {parts.map((p) => {
        const id = parts.length === 1 && !question.parts ? idPrefix : `${idPrefix}-${p.id}`;
        const set = (v: string) => onChange({ ...values, [p.id]: v });
        if (p.kind === 'choice' && asSelect) {
          return (
            <div key={p.id} className="flex flex-wrap items-center gap-2">
              <label htmlFor={id} className="w-16 text-sm font-medium">
                {p.label}
              </label>
              <select id={id} value={values[p.id] ?? ''} onChange={(e) => set(e.target.value)} disabled={disabled} className="min-w-0 max-w-full flex-1 rounded-md border border-line bg-bg px-2 py-1.5">
                <option value="">Choose…</option>
                {(p.options ?? []).map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
          );
        }
        if (p.kind === 'choice') {
          return (
            <fieldset key={p.id} className="flex flex-wrap items-center gap-3" disabled={disabled}>
              <legend className="mb-1 text-sm font-medium">{p.label}</legend>
              {(p.options ?? []).map((o) => (
                <label key={o} className="flex items-center gap-1.5">
                  <input type="radio" name={id} value={o} checked={values[p.id] === o} onChange={() => set(o)} />
                  {o}
                </label>
              ))}
            </fieldset>
          );
        }
        if (p.kind === 'code') {
          return (
            <label key={p.id} htmlFor={id} className="flex flex-col gap-1">
              <span className="text-sm font-medium">{p.label}</span>
              <textarea
                id={id}
                value={values[p.id] ?? ''}
                onChange={(e) => set(e.target.value)}
                disabled={disabled}
                rows={5}
                spellCheck={false}
                autoComplete="off"
                className="min-w-0 rounded-md border border-line bg-bg px-3 py-2 font-code text-base"
              />
            </label>
          );
        }
        return (
          <label key={p.id} htmlFor={id} className="flex flex-col gap-1">
            <span className={question.parts ? 'text-sm font-medium' : 'sr-only'}>{p.label}</span>
            <input
              id={id}
              value={values[p.id] ?? ''}
              onChange={(e) => set(e.target.value)}
              disabled={disabled}
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 rounded-md border border-line bg-bg px-3 py-2 font-code text-lg"
            />
          </label>
        );
      })}
    </div>
  );
}

export function QuestionText({ question }: { question: Question }) {
  return (
    <>
      <p className="text-lg whitespace-pre-line">{question.prompt}</p>
      {question.display && <pre className="w-fit rounded-md bg-surface-2 px-4 py-2 font-code text-xl leading-relaxed">{question.display}</pre>}
      {question.tables?.map((t, i) => <DataTable key={i} caption={t.caption} columns={t.columns} rows={t.rows} maxHeight="14rem" />)}
    </>
  );
}
