import { lazy, Suspense, useEffect, useState, type ComponentType, type LazyExoticComponent } from 'react';
import { findModule, type AnyGenerator } from '../modules/catalog';
import type { Mode } from '../platform/progress';
import { useApp } from '../shared/app-store';
import { authoredFor } from '../shared/authored';
import { GeneratorChallenge } from '../shared/GeneratorChallenge';
import { QuestionPlayer } from '../shared/QuestionPlayer';
import { PaperBadge, SyllabusBadge } from '../shared/SyllabusBadge';

const MODES: { value: Mode; label: string; description: string }[] = [
  { value: 'explore', label: 'Explore', description: 'Sandbox: try things out freely.' },
  { value: 'practise', label: 'Practise', description: 'Generated questions with hints and instant feedback.' },
  { value: 'challenge', label: 'Challenge', description: 'Timed set, marked at the end, no hints.' },
];

/** Each module's tools by mode, loaded on demand so their code stays out of the start-up bundle. */
const TOOLS: Record<string, Partial<Record<Mode, LazyExoticComponent<ComponentType>>>> = {
  pseudocode: { explore: lazy(() => import('../modules/pseudocode/PseudocodeIde')) },
  trace: {
    explore: lazy(() => import('../modules/trace/TraceExplore')),
    practise: lazy(() => import('../modules/trace/TracePractise')),
    challenge: lazy(() => import('../modules/trace/TraceChallenge')),
  },
  logic: {
    explore: lazy(() => import('../modules/logic/LogicExplore')),
    practise: lazy(() => import('../modules/logic/LogicPractise')),
    challenge: lazy(() => import('../modules/logic/LogicChallenge')),
  },
  numbers: { explore: lazy(() => import('../modules/numbers/NumbersExplore')) },
  fde: { explore: lazy(() => import('../modules/fde/FdeExplore')) },
  media: { explore: lazy(() => import('../modules/media/MediaExplore')) },
  network: { explore: lazy(() => import('../modules/network/NetworkExplore')) },
  sql: {
    explore: lazy(() => import('../modules/sql/SqlExplore')),
    practise: lazy(() => import('../modules/sql/SqlPractise')),
  },
  validation: {
    explore: lazy(() => import('../modules/validation/ValidationExplore')),
    practise: lazy(() => import('../modules/validation/ValidationPractise')),
  },
};

export function ModuleScreen({ moduleId }: { moduleId: string }) {
  const navigate = useApp((s) => s.navigate);
  const module = findModule(moduleId);
  const tools = TOOLS[moduleId] ?? {};
  // Bundled generators, plus the teacher's imported questions for this module's syllabus references.
  const [authored] = useState(() => (module ? authoredFor(module.syllabusRefs) : []));
  // The module's own generators load on demand (keeps the engines out of the start-up bundle).
  const [loaded, setLoaded] = useState<AnyGenerator[] | null>(module?.loadGenerators ? null : []);
  useEffect(() => {
    let cancelled = false;
    module
      ?.loadGenerators?.()
      .then((g) => !cancelled && setLoaded(g))
      .catch((e: unknown) => {
        console.error('Could not load questions', e);
        if (!cancelled) setLoaded([]);
      });
    return () => {
      cancelled = true;
    };
  }, [module]);
  const generators = loaded ? [...loaded, ...authored] : null;
  const hasQuestions = !!module?.loadGenerators || authored.length > 0;
  const [mode, setMode] = useState<Mode>(tools.practise || hasQuestions || !tools.explore ? 'practise' : 'explore');
  const Tool = tools[mode];

  if (!module) return <p>Unknown module.</p>;

  return (
    <div className="space-y-3">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" onClick={() => navigate({ screen: 'home' })} className="text-sm text-accent hover:underline">
          ← All modules
        </button>
        <span className="font-code font-bold text-muted">{module.code}</span>
        <h1 className="text-xl font-bold">{module.title}</h1>
        <PaperBadge paper={module.paper} />
        <SyllabusBadge refs={module.syllabusRefs} />
      </header>

      <div role="tablist" aria-label="Mode" className="flex items-end gap-1 border-b border-line">
        {MODES.map((m) => (
          <button
            key={m.value}
            type="button"
            role="tab"
            aria-selected={mode === m.value}
            onClick={() => setMode(m.value)}
            className="-mb-px border-b-2 border-transparent px-4 py-1.5 font-medium text-muted hover:text-fg aria-selected:border-accent aria-selected:text-fg"
          >
            {m.label}
          </button>
        ))}
        <p className="ml-3 pb-1.5 text-sm text-muted">{MODES.find((m) => m.value === mode)?.description}</p>
      </div>

      <div role="tabpanel">
        {Tool ? (
          <Suspense fallback={<p className="text-muted">Loading…</p>}>
            <Tool />
            {/* Modules with their own Practise tool show the teacher's questions underneath it. */}
            {mode === 'practise' && authored.length > 0 && (
              <section aria-label="Your teacher’s questions" className="mt-6 space-y-2 border-t border-line pt-4">
                <h2 className="text-lg font-semibold">Your teacher’s questions</h2>
                <QuestionPlayer moduleId={module.id} generators={authored} />
              </section>
            )}
          </Suspense>
        ) : hasQuestions && mode !== 'explore' && !generators ? (
          <p className="text-muted">Loading…</p>
        ) : mode === 'practise' && generators?.length ? (
          <QuestionPlayer moduleId={module.id} generators={generators} />
        ) : mode === 'challenge' && generators?.length ? (
          <GeneratorChallenge moduleId={module.id} generators={generators} />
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
