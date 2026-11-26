import type { GateType } from '@ss/logic-engine';

/**
 * Distinctive-shape gate symbols (syllabus section 4), drawn in a 70 × 50 box:
 * inputs enter on the left (at y = 15 and 35, or 25 for NOT), output leaves on the right at y = 25.
 */
const BODY: Record<GateType, { body: string; extra?: string; bubble?: number; inputTo: number; outFrom: number }> = {
  AND: { body: 'M15 5 H35 A20 20 0 0 1 35 45 H15 Z', inputTo: 15, outFrom: 55 },
  NAND: { body: 'M12 5 H30 A20 20 0 0 1 30 45 H12 Z', bubble: 54.5, inputTo: 12, outFrom: 59 },
  OR: { body: 'M12 5 Q40 5 55 25 Q40 45 12 45 Q22 25 12 5 Z', inputTo: 16, outFrom: 55 },
  NOR: { body: 'M10 5 Q36 5 50 25 Q36 45 10 45 Q20 25 10 5 Z', bubble: 54.5, inputTo: 14, outFrom: 59 },
  XOR: { body: 'M15 5 Q42 5 56 25 Q42 45 15 45 Q25 25 15 5 Z', extra: 'M8 45 Q18 25 8 5', inputTo: 12, outFrom: 56 },
  NOT: { body: 'M15 7 L48 25 L15 43 Z', bubble: 52.5, inputTo: 15, outFrom: 57 },
};

export function GateShape({ type, strokeWidth = 2.5 }: { type: GateType; strokeWidth?: number }) {
  const s = BODY[type];
  const ys = type === 'NOT' ? [25] : [15, 35];
  return (
    <g fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round">
      {ys.map((y) => (
        <path key={y} d={`M0 ${y} H${s.inputTo}`} />
      ))}
      <path d={`M${s.outFrom} 25 H70`} />
      <path d={s.body} fill="var(--surface)" />
      {s.extra && <path d={s.extra} />}
      {s.bubble !== undefined && <circle cx={s.bubble} cy={25} r={4.5} fill="var(--surface)" />}
    </g>
  );
}

/** Small gate icon for buttons. */
export function GateIcon({ type }: { type: GateType }) {
  return (
    <svg viewBox="-2 0 74 50" width="36" height="25" aria-hidden="true" className="text-fg">
      <GateShape type={type} strokeWidth={3.5} />
    </svg>
  );
}
