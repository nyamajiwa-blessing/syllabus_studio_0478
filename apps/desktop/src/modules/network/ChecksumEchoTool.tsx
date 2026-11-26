import { CHECKSUM_METHODS, echoCheck, findChecksumMethod, textBytes, type EchoResult } from '@ss/network-engine';
import { createRng } from '@ss/question-engine';
import { useEffect, useState } from 'react';
import { openStore } from '../../platform/kv';
import { useSettingsLocked } from '../../platform/teacher';
import { SyllabusBadge } from '../../shared/SyllabusBadge';

const SETTINGS = 'settings.json';
const METHOD_KEY = 'network.checksumMethod';

function Diff({ text, against }: { text: string; against: string }) {
  return (
    <>
      {[...text].map((c, i) => (
        <span key={i} className={c !== against[i] ? 'rounded bg-bad/25 font-bold text-bad' : ''}>
          {c === ' ' ? '␣' : c}
        </span>
      ))}
    </>
  );
}

/** 2.2.2: checksums, with the method chosen by the teacher. */
function ChecksumLab() {
  const [methodId, setMethodId] = useState(CHECKSUM_METHODS[0]?.id ?? 'mod256');
  const [text, setText] = useState('DATA');
  const [interference, setInterference] = useState(false);
  const [sent, setSent] = useState<{ received: number[] } | null>(null);
  const [n, setN] = useState(0);
  const locked = useSettingsLocked();
  const method = findChecksumMethod(methodId);
  const bytes = textBytes(text);
  const sum = method.compute(bytes);

  useEffect(() => {
    let cancelled = false;
    openStore(SETTINGS)
      .then((s) => s.get<string>(METHOD_KEY))
      .then((id) => {
        if (!cancelled && id) setMethodId(id);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const chooseMethod = (id: string) => {
    setMethodId(id);
    setSent(null);
    void openStore(SETTINGS).then((s) => s.set(METHOD_KEY, id));
  };

  const send = () => {
    const rng = createRng(77 + n);
    setN((x) => x + 1);
    const received = [...bytes];
    if (interference && received.length) {
      const i = rng.int(0, received.length - 1);
      received[i] = ((received[i] as number) ^ (1 << rng.int(0, 6))) & 255;
    }
    setSent({ received });
  };

  const recomputed = sent ? method.compute(sent.received) : null;
  return (
    <section aria-label="Checksum" className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <h3 className="flex items-center gap-2 font-semibold">
        Checksum <SyllabusBadge refs={['2.2.2']} />
      </h3>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Checksum method {locked ? '(set by your teacher)' : '(teachers: pick the one your class uses; it is remembered on this computer)'}</span>
        <select disabled={locked} value={methodId} onChange={(e) => chooseMethod(e.target.value)} className="max-w-xl rounded-md border border-line bg-surface px-2 py-1">
          {CHECKSUM_METHODS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <span className="text-sm text-muted">{method.description}</span>
      </label>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Data</span>
          <input
            value={text}
            maxLength={10}
            onChange={(e) => {
              setText(e.target.value);
              setSent(null);
            }}
            className="w-40 rounded-md border border-line bg-bg px-2 py-1 font-code"
          />
        </label>
        <label className="flex items-center gap-2 pb-1 text-sm">
          <input type="checkbox" checked={interference} onChange={(e) => setInterference(e.target.checked)} />
          Interference on the way
        </label>
        <button type="button" disabled={!text} onClick={send} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg disabled:opacity-40">
          Send
        </button>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-md bg-surface-2 p-3">
          <p className="font-medium">Sender</p>
          <p className="font-code text-sm">Bytes: {bytes.join(', ') || '—'}</p>
          <ol className="font-code text-sm">
            {bytes.length > 0 && method.working(bytes).map((w) => <li key={w}>{w}</li>)}
          </ol>
          <p className="text-sm">The checksum {sum} is sent with the data.</p>
        </div>
        {sent && recomputed !== null && (
          <div className="rounded-md bg-surface-2 p-3">
            <p className="font-medium">Receiver</p>
            <p className="font-code text-sm">
              Bytes:{' '}
              {sent.received.map((b, i) => (
                <span key={i} className={b !== bytes[i] ? 'rounded bg-bad/25 font-bold text-bad' : ''}>
                  {b}
                  {i < sent.received.length - 1 ? ', ' : ''}
                </span>
              ))}
            </p>
            <ol className="font-code text-sm">
              {method.working(sent.received).map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ol>
            <p role="status" className={recomputed === sum ? 'text-good' : 'font-semibold text-bad'}>
              {recomputed === sum ? `${recomputed} matches the checksum sent (${sum}): no error detected.` : `${recomputed} doesn’t match the checksum sent (${sum}): error detected, so the receiver asks for the data to be sent again.`}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

/** 2.2.2: echo check, including an error on the way back. */
function EchoLab() {
  const [text, setText] = useState('PAY 120');
  const [there, setThere] = useState(false);
  const [back, setBack] = useState(true);
  const [result, setResult] = useState<EchoResult | null>(null);
  const [n, setN] = useState(0);
  const send = () => {
    setResult(echoCheck(text, there, back, createRng(321 + n)));
    setN((x) => x + 1);
  };
  return (
    <section aria-label="Echo check" className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <h3 className="flex items-center gap-2 font-semibold">
        Echo check <SyllabusBadge refs={['2.2.2']} />
      </h3>
      <p className="text-sm text-muted">The receiver sends a copy of the data back. The sender compares it with what it sent.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Data</span>
          <input value={text} maxLength={16} onChange={(e) => setText(e.target.value)} className="w-40 rounded-md border border-line bg-bg px-2 py-1 font-code" />
        </label>
        <label className="flex items-center gap-2 pb-1 text-sm">
          <input type="checkbox" checked={there} onChange={(e) => setThere(e.target.checked)} />
          Error on the way there
        </label>
        <label className="flex items-center gap-2 pb-1 text-sm">
          <input type="checkbox" checked={back} onChange={(e) => setBack(e.target.checked)} />
          Error on the way back
        </label>
        <button type="button" disabled={!text} onClick={send} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg disabled:opacity-40">
          Send and echo back
        </button>
      </div>
      {result && (
        <div className="space-y-1">
          <p className="font-code">
            <span className="inline-block w-44 font-sans text-sm text-muted">Sender sent</span>
            {result.sent}
          </p>
          <p className="font-code">
            <span className="inline-block w-44 font-sans text-sm text-muted">Receiver got</span>
            <Diff text={result.received} against={result.sent} />
            <span className="ml-2 font-sans text-sm">{result.receiverCorrect ? '(correct)' : '(wrong)'}</span>
          </p>
          <p className="font-code">
            <span className="inline-block w-44 font-sans text-sm text-muted">Sent back to the sender</span>
            <Diff text={result.echoed} against={result.sent} />
          </p>
          <p role="status" className={result.errorDetected ? 'font-semibold text-bad' : 'text-good'}>
            {result.errorDetected ? 'Error detected. ' : 'No error detected. '}
            <span className="font-normal text-fg">{result.explanation}</span>
          </p>
        </div>
      )}
    </section>
  );
}

/** 2.2.2: checksums and echo checks. */
export function ChecksumEchoTool() {
  return (
    <div className="space-y-4">
      <ChecksumLab />
      <EchoLab />
    </div>
  );
}
