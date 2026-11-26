import { useState } from 'react';
import { SyllabusBadge } from '../../shared/SyllabusBadge';
import { CpuSimulator } from './CpuSimulator';
import { PerformanceTool } from './PerformanceTool';

const TOOLS = [
  { id: 'cpu', label: 'FDE cycle simulator', refs: ['3.1.1', '3.1.2', '3.1.4'], Tool: CpuSimulator },
  { id: 'performance', label: 'Cores, cache and clock', refs: ['3.1.3'], Tool: PerformanceTool },
] as const;

/** M5 Explore: the FDE cycle simulator and the performance sandbox. */
export default function FdeExplore() {
  const [tool, setTool] = useState<(typeof TOOLS)[number]['id']>('cpu');
  const current = TOOLS.find((t) => t.id === tool) ?? TOOLS[0];
  const Tool = current.Tool;
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Tool" className="flex flex-wrap gap-2">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tool === t.id}
            onClick={() => setTool(t.id)}
            className="flex items-center gap-2 rounded-md border border-line px-3 py-1.5 text-sm font-medium aria-selected:border-accent aria-selected:bg-accent/10"
          >
            {t.label} <SyllabusBadge refs={[...t.refs]} />
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={current.label}>
        <Tool />
      </div>
    </div>
  );
}
