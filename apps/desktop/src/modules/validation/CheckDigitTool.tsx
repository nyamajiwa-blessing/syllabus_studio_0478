import { createRng, randomSetSeed, type CheckDigitAlgorithm } from '@ss/question-engine';
import { computeCheckDigit, describeAlgorithm, detectionStats, verifyCode } from '@ss/validation-engine';
import { useMemo, useState } from 'react';
import { CHECK_DIGIT_ALGORITHMS } from './content';

const CUSTOM = 'custom';

/** 2.2.3: work out and verify check digits, and see which typing errors they catch. */
export function CheckDigitTool() {
  const [algId, setAlgId] = useState(CHECK_DIGIT_ALGORITHMS[0]?.id ?? CUSTOM);
  const [custom, setCustom] = useState({ weights: '5, 4, 3, 2', modulus: 11, method: 'complement' as 'complement' | 'remainder', tenSymbol: 'X', dataLength: 4 });
  const alg: CheckDigitAlgorithm | null = useMemo(() => {
    if (algId !== CUSTOM) return CHECK_DIGIT_ALGORITHMS.find((a) => a.id === algId) ?? null;
    const weights = custom.weights.split(/[,\s]+/).map(Number).filter((w) => Number.isInteger(w));
    if (weights.length === 0 || custom.modulus < 2 || custom.dataLength < 1) return null;
    return { kind: 'check-digit-algorithm', id: CUSTOM, syllabusRefs: ['2.2.3'], name: 'Custom method', weights, modulus: custom.modulus, method: custom.method, tenSymbol: custom.tenSymbol || undefined, dataLength: custom.dataLength };
  }, [algId, custom]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        A check digit is calculated from the other digits and added to the end of a code. When the code is entered, the calculation is done again: if the
        result doesn’t match the check digit, a digit has been typed or scanned wrongly.
      </p>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">
          Method
          <select value={algId} onChange={(e) => setAlgId(e.target.value)} className="rounded-md border border-line bg-surface px-2 py-1">
            {CHECK_DIGIT_ALGORITHMS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
            <option value={CUSTOM}>Custom (from an exam question)…</option>
          </select>
        </label>
        {algId === CUSTOM && (
          <>
            <label className="flex flex-col gap-1">
              Weights
              <input value={custom.weights} onChange={(e) => setCustom({ ...custom, weights: e.target.value })} className="w-36 rounded-md border border-line bg-bg px-2 py-1 font-code" />
            </label>
            <label className="flex flex-col gap-1">
              Modulus
              <input type="number" value={custom.modulus} onChange={(e) => setCustom({ ...custom, modulus: Number(e.target.value) })} className="w-20 rounded-md border border-line bg-bg px-2 py-1 font-code" />
            </label>
            <label className="flex flex-col gap-1">
              Check digit is
              <select value={custom.method} onChange={(e) => setCustom({ ...custom, method: e.target.value as 'complement' | 'remainder' })} className="rounded-md border border-line bg-surface px-2 py-1">
                <option value="complement">modulus − remainder</option>
                <option value="remainder">the remainder</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              Data digits
              <input type="number" min={1} max={20} value={custom.dataLength} onChange={(e) => setCustom({ ...custom, dataLength: Number(e.target.value) })} className="w-20 rounded-md border border-line bg-bg px-2 py-1 font-code" />
            </label>
            <label className="flex flex-col gap-1">
              10 is written
              <input value={custom.tenSymbol} maxLength={1} onChange={(e) => setCustom({ ...custom, tenSymbol: e.target.value })} className="w-14 rounded-md border border-line bg-bg px-2 py-1 font-code" />
            </label>
          </>
        )}
      </div>
      {alg ? <Calculator key={JSON.stringify(alg)} alg={alg} /> : <p className="text-sm text-bad">Enter whole-number weights, a modulus of 2 or more, and at least 1 data digit.</p>}
    </div>
  );
}

function Calculator({ alg }: { alg: CheckDigitAlgorithm }) {
  const sample = useMemo(() => {
    const rng = createRng(alg.dataLength * 31 + alg.modulus);
    return Array.from({ length: alg.dataLength }, () => rng.int(0, 9)).join('');
  }, [alg]);
  const [data, setData] = useState(alg.weights.length === 2 && alg.dataLength === 12 ? '978030640615' : sample);
  const [code, setCode] = useState('');
  const [error, setError] = useState<{ code: string; note: string } | null>(null);
  const clean = data.replace(/\D/g, '').slice(0, alg.dataLength);
  const complete = clean.length === alg.dataLength;
  const w = complete ? computeCheckDigit(alg, clean) : null;
  const stats = complete ? detectionStats(alg, clean) : null;
  const check = code.trim() ? verifyCode(alg, code) : null;

  const makeError = (kind: 'change' | 'swap') => {
    if (!w) return;
    const rng = createRng(randomSetSeed());
    const i = rng.int(0, clean.length - 2);
    let bad: string;
    let note: string;
    if (kind === 'swap' && clean[i] !== clean[i + 1]) {
      bad = clean.slice(0, i) + clean[i + 1] + clean[i] + clean.slice(i + 2);
      note = `Digits ${i + 1} and ${i + 2} swapped`;
    } else {
      const d = (Number(clean[i]) + rng.int(1, 9)) % 10;
      bad = clean.slice(0, i) + d + clean.slice(i + 1);
      note = `Digit ${i + 1} changed from ${clean[i]} to ${d}`;
    }
    setError({ code: bad + w.char, note });
    setCode(bad + w.char);
  };

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="space-y-3">
        <p className="text-sm">{describeAlgorithm(alg)}</p>
        <label className="flex items-center gap-2 text-sm">
          Data ({alg.dataLength} digits)
          <input value={data} onChange={(e) => setData(e.target.value)} inputMode="numeric" spellCheck={false} className="w-48 rounded-md border border-line bg-bg px-2 py-1 font-code" />
        </label>
        {!complete ? (
          <p className="text-sm text-muted">Enter {alg.dataLength} digits ({clean.length} so far).</p>
        ) : (
          w && (
            <>
              <div className="overflow-x-auto">
                <table className="border-collapse font-code text-sm">
                  <tbody>
                    {(
                      [
                        ['Digit', w.digits],
                        ['× weight', w.weights],
                        ['= product', w.products],
                      ] as const
                    ).map(([label, row]) => (
                      <tr key={label}>
                        <th scope="row" className="pr-2 text-right font-sans font-normal text-muted">
                          {label}
                        </th>
                        {row.map((v, i) => (
                          <td key={i} className="border border-line px-2 py-1 text-center">
                            {v}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ol className="list-decimal space-y-1 pl-5 text-sm">
                {w.steps.slice(1).map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
              <p className="text-lg">
                Full code: <span className="font-code font-bold">{clean}</span>
                <span className="rounded bg-accent px-1 font-code font-bold text-accent-fg">{w.char}</span>
              </p>
            </>
          )
        )}
      </section>

      <section className="space-y-3">
        <div className="space-y-2 rounded-lg border border-line bg-surface p-4">
          <h3 className="font-semibold">Check a code</h3>
          <input
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setError(null);
            }}
            placeholder={`${alg.dataLength + 1} characters`}
            aria-label="Code to check"
            spellCheck={false}
            className="w-full rounded-md border border-line bg-bg px-2 py-1 font-code"
          />
          {w && (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => makeError('change')} className="rounded-md border border-line px-2 py-1 text-xs hover:bg-surface-2">
                Make a typing error
              </button>
              <button type="button" onClick={() => makeError('swap')} className="rounded-md border border-line px-2 py-1 text-xs hover:bg-surface-2">
                Swap two neighbouring digits
              </button>
            </div>
          )}
          {error && <p className="text-xs text-muted">{error.note} in the code above.</p>}
          {check && (
            <p role="status" className={`text-sm font-semibold ${check.valid ? 'text-good' : 'text-bad'}`}>
              {check.error ?? (check.valid ? `✓ Valid: the check digit ${check.given} matches.` : `✗ Not valid: the check digit should be ${check.expected}, but the code ends in ${check.given}. The error is detected.`)}
            </p>
          )}
          {error && check?.valid && <p className="text-sm text-bad">This error was NOT detected: the wrong code still has a matching check digit.</p>}
        </div>
        {stats && (
          <div className="space-y-1 rounded-lg border border-line bg-surface p-4 text-sm">
            <h3 className="font-semibold">Which errors does it catch, for this code?</h3>
            <p>
              Single mistyped digits: <b>{stats.single.detected}</b> of {stats.single.total} detected.
            </p>
            <p>
              Two neighbouring digits swapped: <b>{stats.transpositions.detected}</b> of {stats.transpositions.total} detected.
            </p>
            {stats.transpositions.missed.length > 0 && <p className="text-muted">Missed: {stats.transpositions.missed.slice(0, 3).join('; ')}.</p>}
          </div>
        )}
      </section>
    </div>
  );
}
