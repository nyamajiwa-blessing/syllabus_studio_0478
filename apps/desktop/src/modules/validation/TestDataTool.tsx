import { CATEGORIES, CATEGORY_LABELS, classify, DEFINITIONS, describeRule, textOfLength, type TestRule } from '@ss/validation-engine';
import { useState } from 'react';

const CHIP: Record<string, string> = {
  normal: 'border-good bg-good/10',
  extreme: 'border-accent bg-accent/10',
  boundary: 'border-warn bg-warn/10',
  abnormal: 'border-bad bg-bad/10',
};

export function CategoryChips({ categories }: { categories: readonly string[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {categories.map((c) => (
        <span key={c} className={`rounded border px-1.5 text-xs font-semibold ${CHIP[c] ?? ''}`}>
          {CATEGORY_LABELS[c as keyof typeof CATEGORY_LABELS]}
        </span>
      ))}
    </span>
  );
}

/** 7.6: normal, abnormal, extreme and boundary test data for a rule. */
export function TestDataTool() {
  const [rule, setRule] = useState<TestRule>({ kind: 'range', field: 'Mark', min: 1, max: 100 });
  const [trial, setTrial] = useState('');
  const set = (patch: Partial<TestRule>) => setRule((r) => ({ ...r, ...patch }) as TestRule);
  const n = (v: string) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
  const valid = rule.min < rule.max;

  const examples = (() => {
    if (!valid) return [];
    const make = (x: number) => (rule.kind === 'length' ? textOfLength(Math.max(0, x)) : String(x));
    const values = [
      make(rule.min - Math.max(5, Math.round((rule.max - rule.min) / 2))),
      make(rule.min - 1),
      make(rule.min),
      make(Math.round((rule.min + rule.max) / 2)),
      make(rule.max),
      make(rule.max + 1),
      make(rule.max + Math.max(5, Math.round((rule.max - rule.min) / 2))),
      ...(rule.kind === 'range' ? ['ten'] : []),
    ];
    return [...new Set(values)].filter((v) => v !== '');
  })();

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <section className="space-y-3">
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="flex flex-col gap-1">
            Rule
            <select
              value={rule.kind}
              onChange={(e) => setRule(e.target.value === 'range' ? { kind: 'range', field: 'Mark', min: 1, max: 100 } : { kind: 'length', field: 'Password', min: 8, max: 12 })}
              className="rounded-md border border-line bg-surface px-2 py-1"
            >
              <option value="range">Whole number in a range</option>
              <option value="length">Text with a length limit</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Field
            <input value={rule.field} onChange={(e) => set({ field: e.target.value })} className="w-28 rounded-md border border-line bg-bg px-2 py-1" />
          </label>
          <label className="flex flex-col gap-1">
            {rule.kind === 'range' ? 'Smallest' : 'Shortest'}
            <input type="number" value={rule.min} onChange={(e) => set({ min: n(e.target.value) })} className="w-20 rounded-md border border-line bg-bg px-2 py-1 font-code" />
          </label>
          <label className="flex flex-col gap-1">
            {rule.kind === 'range' ? 'Largest' : 'Longest'}
            <input type="number" value={rule.max} onChange={(e) => set({ max: n(e.target.value) })} className="w-20 rounded-md border border-line bg-bg px-2 py-1 font-code" />
          </label>
        </div>
        {!valid ? (
          <p className="text-sm text-bad">The smallest value must be less than the largest.</p>
        ) : (
          <>
            <p className="font-medium">{describeRule(rule)}</p>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-surface-2 text-left">
                  <th scope="col" className="border border-line px-2 py-1">Test value</th>
                  <th scope="col" className="border border-line px-2 py-1">Expected result</th>
                  <th scope="col" className="border border-line px-2 py-1">Type of test data</th>
                  <th scope="col" className="border border-line px-2 py-1">Why</th>
                </tr>
              </thead>
              <tbody>
                {examples.map((v) => {
                  const c = classify(rule, v);
                  return (
                    <tr key={v} className="align-top">
                      <td className="border border-line px-2 py-1 font-code">
                        {v}
                        {rule.kind === 'length' && <span className="ml-1 font-sans text-xs text-muted">({v.length})</span>}
                      </td>
                      <td className={`border border-line px-2 py-1 font-semibold ${c.accepted ? 'text-good' : 'text-bad'}`}>{c.accepted ? 'Accepted' : 'Rejected'}</td>
                      <td className="border border-line px-2 py-1">
                        <CategoryChips categories={c.categories} />
                      </td>
                      <td className="border border-line px-2 py-1 text-xs">{c.explanation}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <label className="flex items-center gap-2 text-sm">
              Try a value
              <input value={trial} onChange={(e) => setTrial(e.target.value)} spellCheck={false} className="w-40 rounded-md border border-line bg-bg px-2 py-1 font-code" />
            </label>
            {trial !== '' && (
              <p role="status" className="flex flex-wrap items-center gap-2 text-sm">
                <CategoryChips categories={classify(rule, trial).categories} /> {classify(rule, trial).explanation}
              </p>
            )}
          </>
        )}
      </section>
      <section className="space-y-2 rounded-lg border border-line bg-surface p-4 text-sm">
        <h3 className="font-semibold">The four types of test data</h3>
        {CATEGORIES.map((c) => (
          <p key={c}>
            <CategoryChips categories={[c]} /> {DEFINITIONS[c]}
          </p>
        ))}
        <p className="text-muted">
          The limits themselves are extreme data, and each is also one half of a boundary pair. The value just outside a limit is the other half of the pair,
          and is also abnormal.
        </p>
      </section>
    </div>
  );
}
