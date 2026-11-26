import { logicalShift, toBinary, type Direction } from '@ss/number-engine';
import { useState } from 'react';
import { BitRegister, toggleBit } from './BitRegister';

/** 1.1.5: logical shifts one place at a time, with the bits that fall off and the ×/÷ effect. */
export function ShiftTool() {
  const [bits, setBits] = useState(toBinary(53, 8));
  const [direction, setDirection] = useState<Direction>('left');
  const [places, setPlaces] = useState(2);
  const [shown, setShown] = useState(0);
  const s = logicalShift(bits, direction, places);
  const value = parseInt(bits, 2);
  const done = shown >= places;

  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setShown(0);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <div className="flex gap-1" role="radiogroup" aria-label="Direction">
          {(['left', 'right'] as const).map((d) => (
            <button key={d} type="button" role="radio" aria-checked={direction === d} onClick={() => reset(setDirection)(d)} className="rounded-md border border-line px-3 py-1 aria-checked:border-accent aria-checked:bg-accent/10">
              {d === 'left' ? '← Left' : 'Right →'}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2">
          Places
          <select value={places} onChange={(e) => reset(setPlaces)(Number(e.target.value))} className="rounded-md border border-line bg-surface px-2 py-1">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <span className="text-muted">Click the bits to set the starting number.</span>
      </div>

      <div className="space-y-2 overflow-x-auto">
        <BitRegister bits={bits} label={`Start: ${value}`} onToggle={(i) => reset(setBits)(toggleBit(bits, i))} />
        {s.steps.slice(0, shown).map((step, k) => {
          const lostBit = s.lost[k];
          const fresh = new Set([direction === 'left' ? 7 : 0]);
          return (
            <div key={k} className="flex items-end gap-3">
              <BitRegister bits={step} label={`After shift ${k + 1}: ${parseInt(step, 2)}`} highlight={fresh} showPlaceValues={false} />
              <span className={`mb-2 font-code text-sm ${lostBit === '1' ? 'font-bold text-bad' : 'text-muted'}`}>
                {direction === 'left' ? `${lostBit} fell off the left` : `${lostBit} fell off the right`}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={done} onClick={() => setShown((n) => n + 1)} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg disabled:opacity-40">
          Shift one place
        </button>
        <button type="button" disabled={done} onClick={() => setShown(places)} className="rounded-md border border-line px-3 py-1.5 text-sm disabled:opacity-40">
          Shift all {places}
        </button>
        <button type="button" onClick={() => setShown(0)} className="rounded-md border border-line px-3 py-1.5 text-sm">
          Start again
        </button>
      </div>

      <div role="status" className="min-h-16 text-sm">
        {done &&
          (s.accurate ? (
            <p className="rounded-md border border-good/50 bg-good/10 p-3">
              A logical {direction} shift of {places} place{places > 1 ? 's' : ''} {direction === 'left' ? 'multiplies' : 'divides'} by 2
              <sup>{places}</sup> = {s.factor}: {value} {direction === 'left' ? '×' : '÷'} {s.factor} = <b>{s.actual}</b>. No 1s were lost, so the answer is exact.
            </p>
          ) : (
            <div className="rounded-md border border-bad/50 bg-bad/10 p-3">
              <p className="font-semibold text-bad">Bits were lost</p>
              <p>
                {direction === 'left'
                  ? `${value} × ${s.factor} = ${s.exact}, which needs more than 8 bits. The 1s that fell off the left are lost, so the register holds ${s.actual}.`
                  : `${value} ÷ ${s.factor} = ${s.exact}, but the 1s that fell off the right are lost, so the result is rounded down to ${s.actual}.`}
              </p>
            </div>
          ))}
        <p className="mt-2 text-muted">In a logical shift, the empty places are always filled with 0 (highlighted).</p>
      </div>
    </div>
  );
}
