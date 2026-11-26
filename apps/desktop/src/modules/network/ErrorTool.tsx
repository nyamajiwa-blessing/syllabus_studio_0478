import {
  charBits,
  checkBlock,
  ERROR_NAMES,
  flipBit,
  interfere,
  parityBlock,
  passesParity,
  withParity,
  type Bit,
  type ErrorKind,
  type Interference,
  type Parity,
  type ParityBlock,
} from '@ss/network-engine';
import { createRng } from '@ss/question-engine';
import { useState } from 'react';
import { SyllabusBadge } from '../../shared/SyllabusBadge';

function ParityPicker({ value, onChange }: { value: Parity; onChange(p: Parity): void }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Parity">
      {(['even', 'odd'] as const).map((p) => (
        <button key={p} type="button" role="radio" aria-checked={value === p} onClick={() => onChange(p)} className="rounded-md border border-line px-3 py-1 text-sm aria-checked:border-accent aria-checked:bg-accent/10">
          {p === 'even' ? 'Even parity' : 'Odd parity'}
        </button>
      ))}
    </div>
  );
}

const textToBits = (text: string): Bit[] => [...text].flatMap((c) => charBits(c, 8));

function bitsToText(bits: readonly Bit[]): string {
  let out = '';
  for (let i = 0; i < bits.length; i += 8) {
    const chunk = bits.slice(i, i + 8);
    if (chunk.length < 8) {
      out += '�';
      break;
    }
    const code = parseInt(chunk.join(''), 2);
    out += code >= 32 && code < 127 ? String.fromCharCode(code) : '�';
  }
  return out;
}

/** 2.2.1: interference causing data loss, gain or change. */
function InterferenceLab() {
  const [text, setText] = useState('Hi!');
  const [result, setResult] = useState<Interference | null>(null);
  const [count, setCount] = useState(0);
  const sent = textToBits(text);
  const hit = (kind: ErrorKind) => {
    setResult(interfere(sent, kind, createRng(9000 + count), kind === 'change' ? 2 : 3));
    setCount((n) => n + 1);
  };
  const marked = new Set(result?.positions ?? []);
  return (
    <section aria-label="Interference" className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <h3 className="flex items-center gap-2 font-semibold">
        Interference <SyllabusBadge refs={['2.2.1']} />
      </h3>
      <p className="text-sm text-muted">Interference on a connection can make bits go missing (data loss), extra bits appear (data gain), or bits flip (data change).</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Data to send</span>
          <input
            value={text}
            maxLength={6}
            onChange={(e) => {
              setText(e.target.value);
              setResult(null);
            }}
            className="w-36 rounded-md border border-line bg-bg px-2 py-1 font-code"
          />
        </label>
        {(Object.keys(ERROR_NAMES) as ErrorKind[]).map((k) => (
          <button key={k} type="button" disabled={!text} onClick={() => hit(k)} className="rounded-md border border-line px-3 py-1.5 text-sm font-medium disabled:opacity-40">
            ⚡ {ERROR_NAMES[k]}
          </button>
        ))}
      </div>
      <div className="space-y-1 overflow-x-auto font-code">
        <p>
          <span className="inline-block w-24 font-sans text-sm text-muted">Sent</span>
          {sent.map((b, i) => (
            <span key={i} className={`${result?.kind === 'loss' && marked.has(i) ? 'rounded bg-bad/25 text-bad' : ''} ${i % 8 === 7 ? 'mr-2' : ''}`}>
              {b}
            </span>
          ))}
          <span className="ml-2 font-sans text-sm">“{text}”</span>
        </p>
        {result && (
          <p>
            <span className="inline-block w-24 font-sans text-sm text-muted">Received</span>
            {result.received.map((b, i) => (
              <span key={i} className={`${result.kind !== 'loss' && marked.has(i) ? 'rounded bg-bad/25 font-bold text-bad' : ''} ${i % 8 === 7 ? 'mr-2' : ''}`}>
                {b}
              </span>
            ))}
            <span className="ml-2 font-sans text-sm">“{bitsToText(result.received)}”</span>
          </p>
        )}
      </div>
      {result && (
        <p role="status" className="text-sm">
          <strong>{ERROR_NAMES[result.kind]}:</strong>{' '}
          {result.kind === 'loss'
            ? `${result.positions.length} bits went missing (highlighted in the sent data), so ${sent.length} bits became ${result.received.length}. Every bit after a lost one moves along, so later characters are wrong too.`
            : result.kind === 'gain'
              ? `${result.positions.length} extra bits appeared (highlighted), so ${sent.length} bits became ${result.received.length}. The bits after them are shifted.`
              : `${result.positions.length} bits flipped (highlighted). The length is the same, but the data is wrong.`}
        </p>
      )}
    </section>
  );
}

/** 2.2.2: a parity bit on one byte; click bits to change them in transit. */
function ParityByteLab() {
  const [ch, setCh] = useState('A');
  const [parity, setParity] = useState<Parity>('even');
  const [flipped, setFlipped] = useState<number[]>([]);
  const byte = withParity(charBits(ch || 'A'), parity);
  const received = byte.map((b, i) => (flipped.includes(i) ? ((1 - b) as Bit) : b));
  const ones = received.filter((b) => b === 1).length;
  const passes = passesParity(received, parity);
  return (
    <section aria-label="Parity check" className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <h3 className="flex items-center gap-2 font-semibold">
        Parity check <SyllabusBadge refs={['2.2.2']} />
      </h3>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          Character
          <input
            value={ch}
            maxLength={1}
            onChange={(e) => {
              setCh(e.target.value);
              setFlipped([]);
            }}
            className="w-12 rounded-md border border-line bg-bg px-2 py-1 text-center font-code"
          />
        </label>
        <ParityPicker
          value={parity}
          onChange={(p) => {
            setParity(p);
            setFlipped([]);
          }}
        />
      </div>
      <p className="text-sm text-muted">
        The left-most bit is the parity bit. It makes the number of 1s {parity}. Click bits to change them on the way, as interference would.
      </p>
      <div className="flex flex-wrap items-center gap-1">
        {received.map((b, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={flipped.includes(i)}
            aria-label={`${i === 0 ? 'Parity bit' : `Bit ${i + 1}`}: ${b}${flipped.includes(i) ? ', changed' : ''}`}
            onClick={() => setFlipped((f) => (f.includes(i) ? f.filter((x) => x !== i) : [...f, i]))}
            className={`h-11 w-10 rounded border font-code text-xl font-bold ${flipped.includes(i) ? 'border-bad bg-bad/15 text-bad' : i === 0 ? 'border-accent bg-accent/10' : 'border-line bg-bg'}`}
          >
            {b}
          </button>
        ))}
      </div>
      <p role="status" className={passes ? 'text-good' : 'font-semibold text-bad'}>
        {ones} 1s: {ones % 2 === 0 ? 'even' : 'odd'}.{' '}
        {passes
          ? flipped.length === 0
            ? 'The byte passes the parity check.'
            : `It passes the parity check, but ${flipped.length} bits were changed: an even number of changes isn’t detected.`
          : 'Error detected: the parity is wrong, so the byte is sent again.'}
      </p>
    </section>
  );
}

/** 2.2.2: a parity block; find the changed bit from the row and column that fail. */
function ParityBlockLab() {
  const [word, setWord] = useState('PARITY');
  const [parity, setParity] = useState<Parity>('even');
  const [error, setError] = useState<{ row: number; column: number } | null>(null);
  const [guess, setGuess] = useState<{ row: number; column: number } | null>(null);
  const [reveal, setReveal] = useState(false);
  const [n, setN] = useState(0);
  const clean: ParityBlock = parityBlock([...(word || 'A')].map((c) => charBits(c)), parity);
  const received = error ? flipBit(clean, error.row, error.column) : clean;
  const check = checkBlock(received);
  const reset = () => {
    setError(null);
    setGuess(null);
    setReveal(false);
  };
  const addError = () => {
    const rng = createRng(500 + n);
    setN((x) => x + 1);
    setError({ row: rng.int(0, clean.rows.length - 1), column: rng.int(0, 7) });
    setGuess(null);
    setReveal(false);
  };
  const right = guess && error && guess.row === error.row && guess.column === error.column;
  return (
    <section aria-label="Parity block" className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <h3 className="flex items-center gap-2 font-semibold">
        Parity block <SyllabusBadge refs={['2.2.2']} />
      </h3>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          Data
          <input
            value={word}
            maxLength={8}
            onChange={(e) => {
              setWord(e.target.value);
              reset();
            }}
            className="w-32 rounded-md border border-line bg-bg px-2 py-1 font-code"
          />
        </label>
        <ParityPicker
          value={parity}
          onChange={(p) => {
            setParity(p);
            reset();
          }}
        />
        <button type="button" onClick={addError} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg">
          ⚡ Send with one changed bit
        </button>
        {error && (
          <button type="button" onClick={() => setReveal(true)} className="rounded-md border border-line px-3 py-1.5 text-sm">
            Show the failing row and column
          </button>
        )}
      </div>
      <p className="text-sm text-muted">Each byte has a parity bit (first column); the parity byte (last row) gives each column {parity} parity too. {error ? 'Click the bit you think was changed.' : ''}</p>
      <table className="font-code">
        <thead>
          <tr className="text-xs text-muted">
            <th />
            {Array.from({ length: 8 }, (_, c) => (
              <th key={c} className={`px-1 font-normal ${reveal && check.badColumns.includes(c) ? 'text-bad' : ''}`}>
                {c === 0 ? 'P' : c + 1}
              </th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {[...received.rows, received.parityByte].map((row, r) => {
            const isParityByte = r === received.rows.length;
            const badRow = reveal && check.badRows.includes(r);
            return (
              <tr key={r} className={isParityByte ? 'border-t-2 border-line' : ''}>
                <th className={`pr-2 text-left text-xs font-normal ${badRow ? 'text-bad' : 'text-muted'}`}>{isParityByte ? 'Parity byte' : `Byte ${r + 1} “${word[r] ?? ''}”`}</th>
                {row.map((b, c) => {
                  const cross = reveal && (badRow || check.badColumns.includes(c));
                  const meet = reveal && badRow && check.badColumns.includes(c);
                  const isGuess = guess?.row === r && guess.column === c;
                  return (
                    <td key={c} className="p-0.5">
                      <button
                        type="button"
                        disabled={!error || isParityByte}
                        onClick={() => setGuess({ row: r, column: c })}
                        aria-label={`${isParityByte ? 'Parity byte' : `Byte ${r + 1}`}, bit ${c + 1}: ${b}`}
                        className={`h-8 w-8 rounded border text-lg ${isGuess ? 'border-accent ring-2 ring-accent' : 'border-line'} ${meet ? 'bg-bad/40 font-bold' : cross ? 'bg-bad/15' : c === 0 || isParityByte ? 'bg-accent/5' : 'bg-bg'}`}
                      >
                        {b}
                      </button>
                    </td>
                  );
                })}
                <td className="pl-2 text-xs">{reveal && !isParityByte ? (passesParity(row, parity) ? '✓' : '✗') : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {guess && error && (
        <p role="status" className={right ? 'text-good' : 'text-bad'}>
          {right
            ? `Correct: byte ${error.row + 1}, bit ${error.column + 1}. Its row and its column are the only ones with the wrong parity, so the receiver could even correct it.`
            : `Not that one. Find the byte (row) whose 1s aren't ${parity}, then the column whose 1s aren't ${parity}.`}
        </p>
      )}
    </section>
  );
}

/** 2.2.1 and 2.2.2: interference, parity checks and parity blocks. */
export function ErrorTool() {
  return (
    <div className="space-y-4">
      <InterferenceLab />
      <ParityByteLab />
      <ParityBlockLab />
    </div>
  );
}
