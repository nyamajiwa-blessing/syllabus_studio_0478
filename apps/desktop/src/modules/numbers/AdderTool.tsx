import { addBinary, parseDenary, toBinary } from '@ss/number-engine';
import { useState } from 'react';
import { toggleBit } from './BitRegister';

/** 1.1.4: add two 8-bit numbers column by column, carrying, and see overflow happen. */
export function AdderTool() {
  const [a, setA] = useState(toBinary(108, 8));
  const [b, setB] = useState(toBinary(55, 8));
  const [revealed, setRevealed] = useState(0);
  const r = addBinary(a, b);
  const done = revealed >= 8;

  // Column c (0 = leftmost bit) is worked out once the rightmost (8 - c) columns are revealed.
  const shown = (c: number) => 8 - c <= revealed;
  const column = (c: number) => r.columns[7 - c];
  const cell = 'h-11 w-11 text-center font-code text-xl';

  const setFrom = (set: (v: string) => void, text: string) => {
    const n = parseDenary(text);
    if (n !== null && n >= 0 && n <= 255) {
      set(toBinary(n, 8));
      setRevealed(0);
    }
  };

  const row = (label: string, bits: string, onToggle?: (i: number) => void, prefix = '') => (
    <tr>
      <th scope="row" className="pr-3 text-right text-sm font-normal text-muted">
        {label}
      </th>
      <td className={`${cell} text-muted`}>{prefix}</td>
      {[...bits].map((bit, i) => (
        <td key={i} className="p-0.5">
          {onToggle ? (
            <button
              type="button"
              onClick={() => {
                onToggle(i);
                setRevealed(0);
              }}
              aria-label={`${label} bit worth ${2 ** (7 - i)}: ${bit}`}
              className={`${cell} rounded-md border ${bit === '1' ? 'border-accent bg-accent text-accent-fg' : 'border-line bg-surface'}`}
            >
              {bit}
            </button>
          ) : (
            <span className={`${cell} block leading-[2.75rem]`}>{bit}</span>
          )}
        </td>
      ))}
    </tr>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          First number (denary)
          <input defaultValue={parseInt(a, 2)} key={`a${a}`} onBlur={(e) => setFrom(setA, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setFrom(setA, e.currentTarget.value)} className="w-20 rounded-md border border-line bg-bg px-2 py-1 font-code" />
        </label>
        <label className="flex items-center gap-2">
          Second number (denary)
          <input defaultValue={parseInt(b, 2)} key={`b${b}`} onBlur={(e) => setFrom(setB, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setFrom(setB, e.currentTarget.value)} className="w-20 rounded-md border border-line bg-bg px-2 py-1 font-code" />
        </label>
        <span className="text-muted">Or click the bits.</span>
      </div>

      <table className="border-separate border-spacing-0">
        <tbody>
          <tr>
            <th scope="row" className="pr-3 text-right text-xs font-normal text-muted">
              place value
            </th>
            <td className="text-center text-xs text-muted">{done && r.overflow ? 'lost' : ''}</td>
            {Array.from({ length: 8 }, (_, i) => (
              <td key={i} className="text-center font-code text-xs text-muted">
                {2 ** (7 - i)}
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row" className="pr-3 text-right text-sm font-normal text-muted">
              carry
            </th>
            <td className={`${cell} text-base font-bold ${done && r.overflow ? 'rounded-md bg-bad/20 text-bad' : ''}`}>{done && r.overflow ? '1' : ''}</td>
            {Array.from({ length: 8 }, (_, c) => {
              // The carry into column c comes from column c + 1 (to its right).
              const into = column(c)?.carryIn ?? 0;
              return (
                <td key={c} className={`${cell} text-base font-bold text-warn`}>
                  {c < 7 && shown(c + 1) && into ? '1' : ''}
                </td>
              );
            })}
          </tr>
          {row(`A = ${parseInt(a, 2)}`, a, (i) => setA(toggleBit(a, i)))}
          {row(`B = ${parseInt(b, 2)}`, b, (i) => setB(toggleBit(b, i)), '+')}
          <tr>
            <td />
            <td colSpan={9} className="border-t-2 border-fg" />
          </tr>
          <tr>
            <th scope="row" className="pr-3 text-right text-sm font-normal text-muted">
              result
            </th>
            <td />
            {Array.from({ length: 8 }, (_, c) => (
              <td key={c} className={`${cell} font-bold ${shown(c) && revealed === 8 - c ? 'rounded-md bg-warn/20' : ''}`}>
                {shown(c) ? column(c)?.bit : ''}
              </td>
            ))}
          </tr>
        </tbody>
      </table>

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={done} onClick={() => setRevealed((n) => n + 1)} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg disabled:opacity-40">
          Next column
        </button>
        <button type="button" disabled={done} onClick={() => setRevealed(8)} className="rounded-md border border-line px-3 py-1.5 text-sm disabled:opacity-40">
          Show all
        </button>
        <button type="button" onClick={() => setRevealed(0)} className="rounded-md border border-line px-3 py-1.5 text-sm">
          Start again
        </button>
      </div>

      <div role="status" className="min-h-16 text-sm">
        {revealed > 0 && !done && (() => {
          const c = r.columns[revealed - 1];
          if (!c) return null;
          return (
            <p>
              Column worth {c.placeValue}: {c.a} + {c.b}
              {c.carryIn ? ' + carried 1' : ''} = {c.total} → write <b>{c.bit}</b>
              {c.carryOut ? ', carry 1 to the next column' : ''}.
            </p>
          );
        })()}
        {done &&
          (r.overflow ? (
            <div className="rounded-md border border-bad/50 bg-bad/10 p-3">
              <p className="font-semibold text-bad">Overflow!</p>
              <p>
                {parseInt(a, 2)} + {parseInt(b, 2)} = {r.trueSum}, but the largest number 8 bits can hold is 255. The 1 carried out of the last column has nowhere to go,
                so it is lost and the register holds {r.sum} = {parseInt(r.sum, 2)}, which is wrong.
              </p>
            </div>
          ) : (
            <p className="rounded-md border border-good/50 bg-good/10 p-3">
              {parseInt(a, 2)} + {parseInt(b, 2)} = {r.trueSum} = <span className="font-code font-bold">{r.sum}</span>. Nothing is carried out of the last column, so there is no
              overflow.
            </p>
          ))}
      </div>
    </div>
  );
}
