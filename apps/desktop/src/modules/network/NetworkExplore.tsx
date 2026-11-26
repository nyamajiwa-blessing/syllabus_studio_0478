import { useState } from 'react';
import { SyllabusBadge } from '../../shared/SyllabusBadge';
import { ArqTool } from './ArqTool';
import { ChecksumEchoTool } from './ChecksumEchoTool';
import { ErrorTool } from './ErrorTool';
import { PacketTool } from './PacketTool';

const TOOLS = [
  { id: 'packets', label: 'Packets', refs: ['2.1.1'], Tool: PacketTool },
  { id: 'errors', label: 'Interference and parity', refs: ['2.2.1', '2.2.2'], Tool: ErrorTool },
  { id: 'checksum', label: 'Checksum and echo check', refs: ['2.2.2'], Tool: ChecksumEchoTool },
  { id: 'arq', label: 'ARQ', refs: ['2.2.4'], Tool: ArqTool },
] as const;

/** M9 Explore: packet switching, errors and how they are detected, and ARQ. */
export default function NetworkExplore() {
  const [tool, setTool] = useState<(typeof TOOLS)[number]['id']>('packets');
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
      <p className="text-sm text-muted">Check digits (2.2.3) are in M8 Validation &amp; Test Data Lab → Explore → Check digits. Practise here includes check-digit questions.</p>
    </div>
  );
}
