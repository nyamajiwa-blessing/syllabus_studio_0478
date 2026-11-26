import { useState } from 'react';
import { findModule } from '../modules/catalog';
import type { Mode } from '../platform/progress';
import { useApp } from '../shared/app-store';
import { QuestionPlayer } from '../shared/QuestionPlayer';
import { PaperBadge, SyllabusBadge } from '../shared/SyllabusBadge';

const MODES: { value: Mode; label: string; description: string }[] = [
  { value: 'explore', label: 'Explore', description: 'Sandbox: try things out freely.' },
  { value: 'practise', label: 'Practise', description: 'Generated questions with hints and instant feedback.' },
  { value: 'challenge', label: 'Challenge', description: 'Timed set, marked at the end, no hints.' },
];

export function ModuleScreen({ moduleId }: { moduleId: string }) {
  const navigate = useApp((s) => s.navigate);
  const module = findModule(moduleId);
  const [mode, setMode] = useState<Mode>('practise');

  if (!module) return <p>Unknown module.</p>;

  const generator = module.generators[0];

  return (
    <div className="space-y-5">
      <button type="button" onClick={() => navigate({ screen: 'home' })} className="text-sm text-accent hover:underline">
        ← All modules
      </button>

      <header className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="font-code font-bold text-muted">{module.code}</span>
          <PaperBadge paper={module.paper} />
        </div>
        <h1 className="text-2xl font-bold">{module.title}</h1>
        <SyllabusBadge refs={module.syllabusRefs} />
      </header>

      <div role="tablist" aria-label="Mode" className="flex gap-1 border-b border-line">
        {MODES.map((m) => (
          <button
            key={m.value}
            type="button"
            role="tab"
            aria-selected={mode === m.value}
            onClick={() => setMode(m.value)}
            className="-mb-px border-b-2 border-transparent px-4 py-2 font-medium text-muted hover:text-fg aria-selected:border-accent aria-selected:text-fg"
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">{MODES.find((m) => m.value === mode)?.description}</p>

      <div role="tabpanel">
        {mode === 'practise' && generator ? (
          <QuestionPlayer moduleId={module.id} generator={generator} />
        ) : (
          <Placeholder phase={module.phase} />
        )}
      </div>
    </div>
  );
}

function Placeholder({ phase }: { phase: number }) {
  return (
    <div className="rounded-lg border border-dashed border-line bg-surface p-8 text-center text-muted">
      This activity is planned for delivery phase {phase}.
    </div>
  );
}
