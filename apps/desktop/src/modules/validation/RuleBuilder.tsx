import { CHECK_NAMES, validate, validationPseudocode, type Check, type CheckKind } from '@ss/validation-engine';
import { useState } from 'react';
import { useApp } from '../../shared/app-store';
import { sendToInterpreter } from '../pseudocode/open';
import { CHECK_DIGIT_ALGORITHMS } from './content';

interface Field {
  name: string;
  checks: Check[];
  value: string;
}

const isbn = CHECK_DIGIT_ALGORITHMS.find((a) => a.id === 'isbn-13') ?? CHECK_DIGIT_ALGORITHMS[0];

const START: Field[] = [
  { name: 'Student code', checks: [{ kind: 'presence' }, { kind: 'length', min: 6, max: 6 }, { kind: 'format', mask: 'LLNNNN' }], value: 'AB12C4' },
  { name: 'Surname', checks: [{ kind: 'presence' }, { kind: 'length', min: 1, max: 30 }], value: '' },
  { name: 'Age', checks: [{ kind: 'presence' }, { kind: 'type', dataType: 'integer' }, { kind: 'range', min: 11, max: 18 }], value: '21' },
  { name: 'Library book ISBN', checks: isbn ? [{ kind: 'check-digit', algorithm: isbn }] : [], value: '978-0-306-40615-7' },
];

function defaultCheck(kind: CheckKind): Check {
  switch (kind) {
    case 'presence':
      return { kind };
    case 'type':
      return { kind, dataType: 'integer' };
    case 'range':
      return { kind, min: 1, max: 100 };
    case 'length':
      return { kind, min: 1, max: 20 };
    case 'format':
      return { kind, mask: 'LLNN' };
    case 'check-digit':
      return { kind, algorithm: CHECK_DIGIT_ALGORITHMS[0] as NonNullable<typeof isbn> };
  }
}

const num = 'w-20 rounded border border-line bg-bg px-1.5 py-0.5 font-code text-sm';

/** 7.5(a): attach validation checks to the fields of a form, and try entries against them. */
export function RuleBuilder() {
  const [fields, setFields] = useState<Field[]>(START);
  const [submitted, setSubmitted] = useState(false);
  const update = (i: number, patch: Partial<Field>) => {
    setFields((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
    setSubmitted(false);
  };
  const allValid = fields.every((f) => validate(f.value, f.checks).valid);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Validation is an automatic check that data is reasonable and sensible. It can’t tell whether the data is actually right: a valid age of 14 might
        still be the wrong age. Change the checks on each field, and type entries to see which checks accept or reject them.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {fields.map((f, i) => (
          <FieldCard key={f.name} field={f} onChange={(patch) => update(i, patch)} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setSubmitted(true)} className="rounded-md bg-accent px-4 py-1.5 font-semibold text-accent-fg">
          Submit form
        </button>
        {submitted && (
          <span role="status" className={`text-sm font-semibold ${allValid ? 'text-good' : 'text-bad'}`}>
            {allValid ? 'All fields passed validation, so the form is accepted.' : 'The form is rejected: fix the fields marked ✗ first.'}
          </span>
        )}
      </div>
    </div>
  );
}

function FieldCard({ field, onChange }: { field: Field; onChange(patch: Partial<Field>): void }) {
  const profileId = useApp((s) => s.activeProfileId);
  const navigate = useApp((s) => s.navigate);
  const [confirming, setConfirming] = useState(false);
  const { valid, results } = validate(field.value, field.checks);
  const unused = (Object.keys(CHECK_NAMES) as CheckKind[]).filter((k) => !field.checks.some((c) => c.kind === k));
  const setCheck = (i: number, c: Check) => onChange({ checks: field.checks.map((x, j) => (j === i ? c : x)) });
  const typeCheck = field.checks.find((c) => c.kind === 'type');
  const id = field.name.replace(/\W/g, '-').toLowerCase();

  const open = async () => {
    const numeric = typeCheck?.kind === 'type' ? typeCheck.dataType : field.checks.some((c) => c.kind === 'range') ? 'real' : undefined;
    await sendToInterpreter(profileId, validationPseudocode(field.name, field.checks, numeric));
    navigate({ screen: 'module', moduleId: 'pseudocode' });
  };

  return (
    <section className="space-y-3 rounded-lg border border-line bg-surface p-4" aria-labelledby={`${id}-label`}>
      <label id={`${id}-label`} htmlFor={id} className="block font-semibold">
        {field.name}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          value={field.value}
          onChange={(e) => onChange({ value: e.target.value })}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={!valid}
          className="min-w-0 flex-1 rounded-md border border-line bg-bg px-3 py-1.5 font-code aria-invalid:border-bad"
        />
        <span className={`text-lg font-bold ${valid ? 'text-good' : 'text-bad'}`} aria-label={valid ? 'valid' : 'invalid'}>
          {valid ? '✓' : '✗'}
        </span>
      </div>

      <ul className="space-y-2 text-sm" aria-label={`Checks on ${field.name}`}>
        {field.checks.map((c, i) => {
          const r = results.find((x) => x.check === c);
          return (
            <li key={c.kind} className="rounded-md border border-line p-2">
              <div className="flex items-start gap-2">
                <span className={`w-4 font-bold ${!r ? 'text-muted' : r.passed ? 'text-good' : 'text-bad'}`}>{!r ? '–' : r.passed ? '✓' : '✗'}</span>
                <div className="flex-1 space-y-1">
                  <div className="font-medium">{CHECK_NAMES[c.kind]}</div>
                  <Params check={c} onChange={(x) => setCheck(i, x)} />
                  <div className={!r ? 'text-muted' : r.passed ? 'text-muted' : 'text-bad'}>{!r ? 'Skipped: the field is empty and optional.' : r.message}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onChange({ checks: field.checks.filter((_, j) => j !== i) })}
                  aria-label={`Remove ${CHECK_NAMES[c.kind]}`}
                  className="text-muted hover:text-bad"
                >
                  ✕
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        {unused.length > 0 && (
          <select
            value=""
            onChange={(e) => onChange({ checks: [...field.checks, defaultCheck(e.target.value as CheckKind)] })}
            aria-label={`Add a check to ${field.name}`}
            className="rounded-md border border-line bg-surface px-2 py-1 text-sm"
          >
            <option value="">Add a check…</option>
            {unused.map((k) => (
              <option key={k} value={k}>
                {CHECK_NAMES[k]}
              </option>
            ))}
          </select>
        )}
        {!confirming ? (
          <button type="button" onClick={() => setConfirming(true)} className="rounded-md border border-line px-2 py-1 text-sm hover:bg-surface-2">
            Open as pseudocode…
          </button>
        ) : (
          <span className="flex flex-wrap items-center gap-2 text-sm">
            This replaces your program in the Pseudocode Interpreter.
            <button type="button" onClick={() => void open()} className="rounded-md bg-accent px-2 py-1 font-semibold text-accent-fg">
              Open
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="rounded-md border border-line px-2 py-1">
              Cancel
            </button>
          </span>
        )}
      </div>
    </section>
  );
}

function Params({ check: c, onChange }: { check: Check; onChange(c: Check): void }) {
  const n = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  switch (c.kind) {
    case 'presence':
      return null;
    case 'type':
      return (
        <select value={c.dataType} onChange={(e) => onChange({ ...c, dataType: e.target.value as 'integer' | 'real' })} aria-label="Data type" className="rounded border border-line bg-surface px-1 py-0.5">
          <option value="integer">whole number</option>
          <option value="real">any number</option>
        </select>
      );
    case 'range':
    case 'length':
      return (
        <span className="flex flex-wrap items-center gap-2">
          {c.kind === 'range' ? 'from' : 'length from'}
          <input type="number" value={c.min} onChange={(e) => onChange({ ...c, min: n(e.target.value) })} aria-label="Minimum" className={num} />
          to
          <input type="number" value={c.max} onChange={(e) => onChange({ ...c, max: n(e.target.value) })} aria-label="Maximum" className={num} />
        </span>
      );
    case 'format':
      return (
        <span className="flex flex-wrap items-center gap-2">
          pattern
          <input value={c.mask} onChange={(e) => onChange({ ...c, mask: e.target.value })} aria-label="Format pattern" className={`${num} w-28`} />
          <span className="text-xs text-muted">L = letter, N = digit, A = either</span>
        </span>
      );
    case 'check-digit':
      return (
        <select
          value={(c.algorithm as { id?: string }).id}
          onChange={(e) => onChange({ ...c, algorithm: CHECK_DIGIT_ALGORITHMS.find((a) => a.id === e.target.value) ?? c.algorithm })}
          aria-label="Check-digit method"
          className="rounded border border-line bg-surface px-1 py-0.5"
        >
          {CHECK_DIGIT_ALGORITHMS.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      );
  }
}

