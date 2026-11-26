import { useState } from 'react';
import { SyllabusBadge } from '../../shared/SyllabusBadge';
import { AdderTool } from './AdderTool';
import { ConverterTool } from './ConverterTool';
import { HexContextTool } from './HexContextTool';
import { ShiftTool } from './ShiftTool';
import { TwosTool } from './TwosTool';

const TOOLS = [
  { id: 'convert', label: 'Converter', ref: '1.1.2', Tool: ConverterTool },
  { id: 'hex', label: 'Hex in context', ref: '1.1.3', Tool: HexContextTool },
  { id: 'add', label: 'Binary addition', ref: '1.1.4', Tool: AdderTool },
  { id: 'shift', label: 'Logical shifts', ref: '1.1.5', Tool: ShiftTool },
  { id: 'twos', label: 'Two’s complement', ref: '1.1.6', Tool: TwosTool },
] as const;

/** M4 Explore: the number-systems tools, each with its working shown. */
export default function NumbersExplore() {
  const [tool, setTool] = useState<(typeof TOOLS)[number]['id']>('convert');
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
