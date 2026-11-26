import { MODULES, type ModuleInfo, type Paper } from '../modules/catalog';
import { useApp } from '../shared/app-store';
import { PaperBadge, SyllabusBadge } from '../shared/SyllabusBadge';

const PAPERS: { paper: Paper; title: string; subtitle: string }[] = [
  { paper: 2, title: 'Paper 2', subtitle: 'Algorithms, programming and logic' },
  { paper: 1, title: 'Paper 1', subtitle: 'Computer systems' },
];

export function HomeScreen() {
  return (
    <div className="space-y-8">
      {PAPERS.map(({ paper, title, subtitle }) => (
        <section key={paper} aria-labelledby={`paper-${paper}`}>
          <h2 id={`paper-${paper}`} className="mb-3 text-xl font-bold">
            {title} <span className="text-base font-normal text-muted">· {subtitle}</span>
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.filter((m) => m.paper === paper).map((m) => (
              <li key={m.id}>
                <ModuleTile module={m} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ModuleTile({ module: m }: { module: ModuleInfo }) {
  const navigate = useApp((s) => s.navigate);
  const available = (m.tools?.length ?? 0) > 0 || m.generators.length > 0;

  return (
    <button
      type="button"
      onClick={() => navigate({ screen: 'module', moduleId: m.id })}
      className="flex h-full w-full flex-col gap-2 rounded-lg border border-line bg-surface p-4 text-left shadow-sm transition hover:border-accent"
    >
      <span className="flex items-center gap-2">
        <span className="font-code text-sm font-bold text-muted">{m.code}</span>
        <PaperBadge paper={m.paper} />
        {!available && <span className="ml-auto text-xs text-muted">Coming in phase {m.phase}</span>}
      </span>
      <span className="text-lg font-semibold">{m.title}</span>
      <span className="text-sm text-muted">{m.summary}</span>
      <span className="mt-auto pt-1">
        <SyllabusBadge refs={m.syllabusRefs} />
      </span>
    </button>
  );
}
