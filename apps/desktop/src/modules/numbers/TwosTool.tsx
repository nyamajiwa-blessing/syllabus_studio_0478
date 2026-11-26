import { denaryToTwosSteps, fromTwos, parseDenary, toTwos, twosPlaceValues } from '@ss/number-engine';
import { useState } from 'react';
import { BitRegister, Panel, toggleBit } from './BitRegister';

const PVS = twosPlaceValues(8);

/** 1.1.6: two's complement with a -128 column, and the "flip the bits, add 1" method step by step. */
export function TwosTool() {
  const [value, setValue] = useState(-45);
  const [text, setText] = useState('-45');
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const bits = toTwos(value);
  const s = denaryToTwosSteps(value);

  const set = (v: number) => {
    setValue(v);
    setText(String(v));
    setError(null);
    setStep(0);
  };

  const enter = (t: string) => {
    setText(t);
    const n = parseDenary(t);
    if (n === null) setError('Use a whole number');
    else if (n < -128 || n > 127) setError('8-bit two’s complement holds -128 to 127');
    else {
      setValue(n);
      setError(null);
      setStep(0);
    }
  };

  const terms = PVS.filter((_, i) => bits[i] === '1');
  const flippedIdx = new Set(Array.from({ length: 8 }, (_, i) => i));
  const negation = s.negation;
  const total = negation ? 3 : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          Denary
          <input
            value={text}
            onChange={(e) => enter(e.target.value)}
            onBlur={() => setText(String(value))}
            aria-invalid={!!error}
            className="w-24 rounded-md border border-line bg-bg px-2 py-1 font-code text-lg aria-invalid:border-bad"
          />
        </label>
        {error && <span className="text-bad">{error}</span>}
        <span className="text-muted">Range −128 to 127. Or click the bits: the leftmost bit is worth −128.</span>
      </div>

      <BitRegister bits={bits} placeValues={PVS} onToggle={(i) => set(fromTwos(toggleBit(bits, i)))} label="8-bit two’s complement" />

      <Panel title="Two’s complement → denary">
        <p className="text-sm">
          {bits[0] === '1' ? 'The leftmost bit is 1, so the number is negative. ' : 'The leftmost bit is 0, so the number is positive. '}
          Add the place values with a 1 under them: <span className="font-code">{terms.length ? terms.join(' + ').replace(/\+ -/g, '- ') : '0'}</span> ={' '}
          <b className="font-code">{value}</b>
        </p>
      </Panel>

      <Panel title="Denary → two’s complement">
        {!negation ? (
          <p className="text-sm">
            {value} is not negative, so write it in binary as normal: <span className="font-code font-bold">{bits}</span>.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col items-start gap-3">
              <BitRegister bits={s.positive} label={`1. Write ${-value} in binary`} showPlaceValues={false} />
              {step >= 1 && <BitRegister bits={negation.flipped} label="2. Flip every bit (0 ↔ 1)" highlight={flippedIdx} showPlaceValues={false} />}
              {step >= 2 && (
                <div className="space-y-1">
                  <BitRegister bits={negation.result} label="3. Add 1" showPlaceValues={false} />
                  <p className="text-sm text-muted">
                    {negation.flipped} + 1:{' '}
                    {negation.plusOne.columns
                      .filter((c) => c.carryIn || c.placeValue === 1)
                      .map((c) => `column ${c.placeValue}: ${c.a} + ${c.placeValue === 1 ? 1 : 0}${c.carryIn ? ' + carry' : ''} = ${c.total}`)
                      .join('; ')}
                    .
                  </p>
                </div>
              )}
              {value === -128 && step >= 2 && (
                <p className="text-sm text-muted">−128 is a special case: 128 doesn’t fit in 8-bit two’s complement, but its pattern 10000000 still gives the right answer.</p>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={step >= total - 1} onClick={() => setStep((n) => n + 1)} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg disabled:opacity-40">
                Next step
              </button>
              <button type="button" onClick={() => setStep(0)} className="rounded-md border border-line px-3 py-1.5 text-sm">
                Start again
              </button>
            </div>
            <p className="text-sm text-muted">The same two steps turn a negative number back into its positive value: flip the bits, then add 1.</p>
          </div>
        )}
      </Panel>
    </div>
  );
}
