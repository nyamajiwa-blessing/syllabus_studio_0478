import { useState } from 'react';
import { SyllabusBadge } from '../../shared/SyllabusBadge';
import { CompressionTool } from './CompressionTool';
import { ImageTool } from './ImageTool';
import { SoundTool } from './SoundTool';

const TOOLS = [
  { id: 'sound', label: 'Sound', refs: ['1.2.2', '1.3.2'], Tool: SoundTool },
  { id: 'image', label: 'Images', refs: ['1.2.3', '1.3.2'], Tool: ImageTool },
  { id: 'compression', label: 'Compression', refs: ['1.3.3', '1.3.4'], Tool: CompressionTool },
] as const;

/** M6 Explore: sound, images and compression, each with live file sizes. */
export default function MediaExplore() {
  const [tool, setTool] = useState<(typeof TOOLS)[number]['id']>('sound');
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
