import type { ReactNode } from 'react';

/**
 * A row of bits under their place values. Bits can be clicked to flip them.
 * Used by every M4 tool, so learners always see binary the same way.
 */
export function BitRegister({
  bits,
  placeValues,
  onToggle,
  label,
  highlight,
  dim,
  showPlaceValues = true,
}: {
  bits: string;
  placeValues?: readonly number[];
  onToggle?(index: number): void;
  label?: string;
  /** Bit positions to draw attention to (e.g. bits just flipped, or a new 0). */
  highlight?: ReadonlySet<number>;
  /** Bit positions to fade (e.g. a column not yet worked out). */
  dim?: ReadonlySet<number>;
  showPlaceValues?: boolean;
}) {
  const pvs = placeValues ?? Array.from({ length: bits.length }, (_, i) => 2 ** (bits.length - 1 - i));
  return (
    <div className="inline-flex flex-col gap-1">
      {label && <span className="text-xs font-semibold text-muted uppercase">{label}</span>}
      <div className="flex gap-1" role="group" aria-label={label ?? 'Binary register'}>
        {[...bits].map((b, i) => {
          const on = b === '1';
          const cls = `flex h-11 w-11 items-center justify-center rounded-md border font-code text-xl font-bold transition-colors ${
            on ? 'border-accent bg-accent text-accent-fg' : 'border-line bg-surface'
          } ${highlight?.has(i) ? 'ring-3 ring-warn' : ''} ${dim?.has(i) ? 'opacity-30' : ''}`;
          const placeValue = pvs[i] ?? 0;
          return (
            <div key={i} className="flex flex-col items-center gap-0.5">
              {showPlaceValues && <span className={`font-code text-xs ${placeValue < 0 ? 'font-bold text-bad' : 'text-muted'}`}>{placeValue}</span>}
              {onToggle ? (
                <button type="button" onClick={() => onToggle(i)} aria-label={`Bit worth ${placeValue}: ${b}`} aria-pressed={on} className={`${cls} hover:brightness-110`}>
                  {b}
                </button>
              ) : (
                <span className={cls} aria-label={`Bit worth ${placeValue}: ${b}`}>
                  {b}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Flip one bit of a binary string. */
export function toggleBit(bits: string, index: number): string {
  return bits.slice(0, index) + (bits[index] === '1' ? '0' : '1') + bits.slice(index + 1);
}

/** Small numbered list of working steps. */
export function Steps({ steps }: { steps: readonly ReactNode[] }) {
  return (
    <ol className="list-decimal space-y-1 pl-5 text-sm">
      {steps.map((s, i) => (
        <li key={i}>{s}</li>
      ))}
    </ol>
  );
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </section>
  );
}
