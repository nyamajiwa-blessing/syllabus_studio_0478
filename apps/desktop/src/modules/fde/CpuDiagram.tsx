import { decode, formatInstruction, type Bus, type CpuState, type Location, type MicroEvent, type Register } from '@ss/cpu-engine';
import { useEffect, useRef } from 'react';

/** Box positions in the 760 × 365 drawing. */
const BOX: Record<Exclude<Location, 'memory'>, { x: number; y: number; w: number; h: number }> = {
  PC: { x: 200, y: 40, w: 110, h: 54 },
  CIR: { x: 200, y: 110, w: 110, h: 54 },
  ACC: { x: 200, y: 180, w: 110, h: 54 },
  MAR: { x: 340, y: 40, w: 110, h: 54 },
  MDR: { x: 340, y: 180, w: 110, h: 54 },
  CU: { x: 30, y: 110, w: 130, h: 54 },
  ALU: { x: 30, y: 180, w: 130, h: 54 },
  input: { x: 180, y: 325, w: 100, h: 32 },
  output: { x: 300, y: 325, w: 100, h: 32 },
};
const MEMORY = { x: 560, y: 10, w: 190, h: 300 };

const BUS_PATH: Record<Bus, string> = {
  address: 'M450,67 L560,67',
  data: 'M450,207 L560,207',
  control: 'M95,110 L95,25 L560,25',
};

/** Paths for each movement, in the direction of travel. */
const PATHS: Record<string, string> = {
  'PC>MAR': 'M310,67 L340,67',
  'MAR>memory': BUS_PATH.address,
  'CU>memory': BUS_PATH.control,
  'memory>MDR': 'M560,207 L450,207',
  'MDR>memory': BUS_PATH.data,
  'MDR>CIR': 'M395,180 L395,137 L310,137',
  'CIR>CU': 'M200,137 L160,137',
  'CIR>MAR': 'M310,125 L325,125 L325,85 L340,85',
  'CIR>PC': 'M255,110 L255,94',
  'MDR>ACC': 'M340,207 L310,207',
  'ACC>MDR': 'M310,207 L340,207',
  'MDR>ALU': 'M395,234 L395,255 L95,255 L95,234',
  'ALU>ACC': 'M160,207 L200,207',
  'ACC>ALU': 'M200,207 L160,207',
  'input>ACC': 'M230,325 L230,234',
  'ACC>output': 'M285,234 L285,300 L350,300 L350,325',
};

const BUS_LABEL: Record<Bus, { x: number; y: number; text: string }> = {
  address: { x: 476, y: 52, text: 'Address bus' },
  data: { x: 476, y: 192, text: 'Data bus' },
  control: { x: 476, y: 16, text: 'Control bus' },
};

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** A value travelling along a path. Animated with requestAnimationFrame (SVG <animate> misbehaves when added after load). */
function MovingToken({ d, value, delay }: { d: string; value: string; delay: number }) {
  const path = useRef<SVGPathElement>(null);
  const token = useRef<SVGGElement>(null);
  useEffect(() => {
    const p = path.current;
    const t = token.current;
    if (!p || !t) return;
    const length = p.getTotalLength();
    const place = (f: number) => {
      const pt = p.getPointAtLength(length * f);
      t.setAttribute('transform', `translate(${pt.x} ${pt.y})`);
    };
    if (prefersReducedMotion()) {
      place(0.5);
      return;
    }
    const duration = 650;
    let start: number | null = null;
    let frame = 0;
    place(0);
    const tick = (now: number) => {
      start ??= now + delay;
      const f = Math.min(1, Math.max(0, (now - start) / duration));
      place(1 - (1 - f) ** 2);
      // Fade out over the last moments, so the token doesn't cover the box it arrives at.
      t.setAttribute('opacity', String(f < 0.8 ? 1 : Math.max(0, (1 - f) / 0.2)));
      if (f < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [d, delay]);
  const width = Math.max(26, value.length * 9 + 12);
  return (
    <g pointerEvents="none">
      <path ref={path} d={d} fill="none" stroke="var(--wire-on)" strokeWidth={4} strokeLinecap="round" opacity={0.55} />
      <g ref={token}>
        <rect x={-width / 2} y={-11} width={width} height={22} rx={11} fill="var(--wire-on)" />
        <text textAnchor="middle" y={5} fontSize={14} fontWeight={700} fill="var(--surface)" fontFamily="var(--font-code)">
          {value}
        </text>
      </g>
    </g>
  );
}

function RegisterBox({ name, state, changed }: { name: Register; state: CpuState; changed: boolean }) {
  const b = BOX[name];
  const value = state[name];
  const cirLoaded = state.instructions > 0 || state.next === 'D' || state.next.startsWith('E');
  const instr = name === 'CIR' && cirLoaded ? decode(value) : null;
  return (
    <g>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={6} fill={changed ? 'var(--run-current)' : 'var(--surface)'} stroke={changed ? 'var(--accent)' : 'var(--text)'} strokeWidth={changed ? 3 : 1.5} />
      <text x={b.x + 8} y={b.y + 16} fontSize={13} fontWeight={700} fill="var(--muted)">
        {name}
      </text>
      <text x={b.x + b.w - 8} y={b.y + 26} textAnchor="end" fontSize={22} fontWeight={700} fill="var(--text)" fontFamily="var(--font-code)">
        {value}
      </text>
      {instr && (
        <text x={b.x + b.w - 8} y={b.y + 46} textAnchor="end" fontSize={14} fill="var(--muted)" fontFamily="var(--font-code)">
          {formatInstruction(instr)}
        </text>
      )}
    </g>
  );
}

function Unit({ at, title, subtitle, active }: { at: keyof typeof BOX; title: string; subtitle: string; active: boolean }) {
  const b = BOX[at];
  return (
    <g>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={6} fill={active ? 'var(--run-current)' : 'var(--surface-2)'} stroke={active ? 'var(--accent)' : 'var(--text)'} strokeWidth={active ? 3 : 1.5} />
      <text x={b.x + b.w / 2} y={b.y + 23} textAnchor="middle" fontSize={16} fontWeight={700} fill="var(--text)">
        {title}
      </text>
      <text x={b.x + b.w / 2} y={b.y + 42} textAnchor="middle" fontSize={11.5} fill="var(--muted)">
        {subtitle}
      </text>
    </g>
  );
}

/** The Von Neumann CPU, memory and buses, with the current micro-step animated. */
export function CpuDiagram({ state, event, eventKey }: { state: CpuState; event: MicroEvent | null; eventKey: number }) {
  const changed = new Set(event?.changed ?? []);
  const busesUsed = new Map<Bus, string>();
  for (const m of event?.moves ?? []) if (m.bus) busesUsed.set(m.bus, m.value);
  const touches = (loc: Location) => (event?.moves ?? []).some((m) => m.from === loc || m.to === loc);
  const addr = event?.memoryAddress;
  const lastOutput = state.outputs.at(-1);

  return (
    <svg viewBox="0 0 760 365" className="h-auto w-full max-w-4xl" role="img" aria-label={`CPU diagram. ${event ? event.text : 'Ready to fetch the first instruction.'}`}>
      {/* CPU outline */}
      <rect x={10} y={10} width={460} height={300} rx={10} fill="none" stroke="var(--muted)" strokeWidth={2} strokeDasharray="6 4" />
      <text x={22} y={32} fontSize={15} fontWeight={700} fill="var(--muted)">
        CPU
      </text>

      {/* Buses */}
      {(Object.keys(BUS_PATH) as Bus[]).map((bus) => {
        const used = busesUsed.has(bus);
        return (
          <g key={bus}>
            <path d={BUS_PATH[bus]} fill="none" stroke={used ? 'var(--wire-on)' : 'var(--wire-off)'} strokeWidth={used ? 7 : 5} strokeLinecap="round" opacity={used ? 1 : 0.6} />
            <text x={BUS_LABEL[bus].x} y={BUS_LABEL[bus].y} fontSize={12.5} fontWeight={used ? 700 : 400} fill={used ? 'var(--text)' : 'var(--muted)'}>
              {BUS_LABEL[bus].text}
            </text>
          </g>
        );
      })}

      {/* Internal connections */}
      {['M310,67 L340,67', 'M395,180 L395,137 L310,137', 'M200,137 L160,137', 'M160,207 L200,207', 'M310,207 L340,207', 'M395,234 L395,255 L95,255 L95,234', 'M310,125 L325,125 L325,85 L340,85', 'M255,110 L255,94'].map((d) => (
        <path key={d} d={d} fill="none" stroke="var(--line)" strokeWidth={2.5} />
      ))}

      <Unit at="CU" title="Control unit" subtitle="decodes, sends signals" active={touches('CU')} />
      <Unit at="ALU" title="ALU" subtitle="calculations, logic" active={touches('ALU')} />
      {(['PC', 'MAR', 'MDR', 'CIR', 'ACC'] as const).map((r) => (
        <RegisterBox key={r} name={r} state={state} changed={changed.has(r)} />
      ))}

      {/* Memory */}
      <rect x={MEMORY.x} y={MEMORY.y} width={MEMORY.w} height={MEMORY.h} rx={8} fill={changed.has('memory') ? 'var(--run-current)' : 'var(--surface-2)'} stroke="var(--text)" strokeWidth={1.5} />
      <text x={MEMORY.x + MEMORY.w / 2} y={MEMORY.y + 26} textAnchor="middle" fontSize={15} fontWeight={700} fill="var(--text)">
        Main memory (RAM)
      </text>
      <text x={MEMORY.x + MEMORY.w / 2} y={MEMORY.y + 46} textAnchor="middle" fontSize={12} fill="var(--muted)">
        instructions and data
      </text>
      {addr !== undefined && (
        <g>
          <rect x={MEMORY.x + 15} y={150} width={MEMORY.w - 30} height={58} rx={6} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2} />
          <text x={MEMORY.x + 25} y={170} fontSize={12.5} fill="var(--muted)">
            Address {addr}
            {event?.signal ? ` · ${event.signal}` : ''}
          </text>
          <text x={MEMORY.x + MEMORY.w - 25} y={197} textAnchor="end" fontSize={20} fontWeight={700} fontFamily="var(--font-code)" fill="var(--text)">
            {state.memory[addr]}
          </text>
        </g>
      )}

      {/* Input and output devices */}
      {(['input', 'output'] as const).map((d) => {
        const b = BOX[d];
        return (
          <g key={d}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={6} fill={touches(d) ? 'var(--run-current)' : 'var(--surface)'} stroke="var(--muted)" strokeWidth={1.5} />
            <text x={b.x + b.w / 2} y={b.y + 21} textAnchor="middle" fontSize={13} fill="var(--text)">
              {d === 'input' ? 'Input' : `Output${lastOutput !== undefined ? `: ${lastOutput}` : ''}`}
            </text>
          </g>
        );
      })}

      {/* The values moving in this step */}
      <g key={eventKey}>
        {(event?.moves ?? []).map((m, i) => {
          const d = PATHS[`${m.from}>${m.to}`];
          return d ? <MovingToken key={i} d={d} value={m.value} delay={i * 350} /> : null;
        })}
      </g>
    </svg>
  );
}
