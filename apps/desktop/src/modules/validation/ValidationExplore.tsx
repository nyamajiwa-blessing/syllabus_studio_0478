import { useState } from 'react';
import { SyllabusBadge } from '../../shared/SyllabusBadge';
import { CheckDigitTool } from './CheckDigitTool';
import { RuleBuilder } from './RuleBuilder';
import { TestDataTool } from './TestDataTool';
import { VerificationTool } from './VerificationTool';

const TOOLS = [
  { id: 'rules', label: 'Validation rules', ref: '7.5(a)', Tool: RuleBuilder },
  { id: 'verify', label: 'Verification', ref: '7.5(b)', Tool: VerificationTool },
  { id: 'test', label: 'Test data', ref: '7.6', Tool: TestDataTool },
  { id: 'digits', label: 'Check digits', ref: '2.2.3', Tool: CheckDigitTool },
] as const;

/** M8 Explore. */
export default function ValidationExplore() {
  const [tool, setTool] = useState<(typeof TOOLS)[number]['id']>('rules');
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
            {t.label} <SyllabusBadge refs={[t.ref]} />
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={current.label}>
        <Tool />
      </div>
    </div>
  );
}
