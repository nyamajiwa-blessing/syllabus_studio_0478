import { DEFAULT_MARK_OPTIONS, type MarkOptions } from '@ss/trace-engine';
import { useEffect, useState } from 'react';
import { openStore } from '../../platform/kv';
import { progressStore, type Mode } from '../../platform/progress';

const SETTINGS = 'settings.json';
const MARK_OPTIONS_KEY = 'trace.markOptions';

/** Marking leniency, saved on this computer. (Teacher mode will lock these in a later phase.) */
export function useMarkOptions(): [MarkOptions, (o: MarkOptions) => void] {
  const [options, setOptions] = useState<MarkOptions>(DEFAULT_MARK_OPTIONS);
  useEffect(() => {
    let cancelled = false;
    openStore(SETTINGS)
      .then((s) => s.get<MarkOptions>(MARK_OPTIONS_KEY))
      .then((saved) => {
        if (saved && !cancelled) setOptions({ ...DEFAULT_MARK_OPTIONS, ...saved });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  const update = (o: MarkOptions) => {
    setOptions(o);
    void openStore(SETTINGS).then((s) => s.set(MARK_OPTIONS_KEY, o));
  };
  return [options, update];
}

export function MarkOptionsControls({ options, onChange }: { options: MarkOptions; onChange(o: MarkOptions): void }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted">Marking options</summary>
      <div className="mt-2 space-y-1 pl-4">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={options.allowRepeats}
            onChange={(e) => onChange({ ...options, allowRepeats: e.target.checked })}
          />
          Accept a value written again when it hasn’t changed
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={options.outputRowTolerance}
            onChange={(e) => onChange({ ...options, outputRowTolerance: e.target.checked })}
          />
          Accept OUTPUT one row above or below
        </label>
      </div>
    </details>
  );
}

export async function recordAttempt(a: {
  profileId: string | null;
  syllabusRef: string;
  mode: Mode;
  itemId: string;
  seed: number;
  score: number;
  maxScore: number;
  durationMs: number;
}): Promise<void> {
  if (!a.profileId) return;
  try {
    await (await progressStore()).record({
      profileId: a.profileId,
      moduleId: 'trace',
      syllabusRef: a.syllabusRef,
      mode: a.mode,
      generatorId: `trace:${a.itemId}`,
      seed: a.seed,
      score: a.score,
      maxScore: a.maxScore,
      durationMs: a.durationMs,
    });
  } catch (e) {
    console.error('Could not save attempt', e);
  }
}

export function ItemPicker<T extends { id: string; title: string }>({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: readonly T[];
  value: string;
  onChange(id: string): void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-md border border-line bg-surface px-2 py-1 text-fg">
        {items.map((p, i) => (
          <option key={p.id} value={p.id}>
            {i + 1}. {p.title}
          </option>
        ))}
      </select>
    </label>
  );
}

export function InputsLine({ inputs }: { inputs: readonly string[] }) {
  if (inputs.length === 0) return <p className="text-sm text-muted">This program has no INPUT.</p>;
  return (
    <p className="text-sm">
      <span className="text-muted">INPUT values, in order: </span>
      <span className="font-code font-bold">{inputs.join(', ')}</span>
    </p>
  );
}

export function HowToTrace() {
  return (
    <details className="rounded-md bg-surface-2 px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium">How to fill in a trace table</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>Work through the program one line at a time, in order.</li>
        <li>Write a value in a variable’s column only when that variable changes (including INPUT).</li>
        <li>Write anything that is output in the OUTPUT column.</li>
        <li>
          Move to a new row when you need to write in a column that already has a value in this row, or in a column to the left
          of the last one you wrote in.
        </li>
      </ul>
    </details>
  );
}
