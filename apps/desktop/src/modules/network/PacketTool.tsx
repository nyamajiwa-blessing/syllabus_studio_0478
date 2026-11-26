import { arrivalOrder, LINKS, makePackets, NODES, reassemble, sendPackets, type Journey, type LinkState } from '@ss/network-engine';
import { useEffect, useRef, useState } from 'react';

const NEXT_STATE: Record<LinkState, LinkState> = { normal: 'congested', congested: 'failed', failed: 'normal' };
const STATE_LABEL: Record<LinkState, string> = { normal: 'working normally', congested: 'congested (slow)', failed: 'broken' };
/** Simulated time units per second of animation. */
const SPEED = 1.6;

const node = (id: string) => NODES.find((n) => n.id === id) as (typeof NODES)[number];

function positionAt(j: Journey, t: number): { x: number; y: number } | null {
  if (j.arrives === null || t < j.departs || t >= j.arrives) return null;
  for (let k = 1; k < j.times.length; k++) {
    const t0 = j.times[k - 1] as number;
    const t1 = j.times[k] as number;
    if (t < t1) {
      const a = node(j.path[k - 1] as string);
      const b = node(j.path[k] as string);
      const f = (t - t0) / (t1 - t0);
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
  }
  return null;
}

/** 2.1.1: a message split into packets, routed across a network, and put back in order. */
export function PacketTool() {
  const [message, setMessage] = useState('Meet at the library at 4pm');
  const [size, setSize] = useState(6);
  const [states, setStates] = useState<Record<string, LinkState>>({});
  const [journeys, setJourneys] = useState<Journey[] | null>(null);
  const [t, setT] = useState(0);
  const clock = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [sends, setSends] = useState(0);
  const packets = makePackets(message, size);
  const end = journeys ? Math.max(0, ...journeys.map((j) => j.arrives ?? j.departs)) + 0.5 : 0;

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last: number | null = null;
    const tick = (now: number) => {
      const dt = last === null ? 0 : (now - last) / 1000;
      last = now;
      clock.current = Math.min(end, clock.current + dt * SPEED);
      setT(clock.current);
      if (clock.current >= end) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, end]);

  const send = () => {
    setJourneys(sendPackets(packets, states, 1000 + sends));
    setSends((n) => n + 1);
    clock.current = 0;
    setT(0);
    setPlaying(true);
  };

  const arrived = journeys ? arrivalOrder(journeys.filter((j) => j.arrives !== null && j.arrives <= t)) : [];
  const undeliverable = journeys?.filter((j) => j.arrives === null) ?? [];
  const allIn = journeys !== null && undeliverable.length === 0 && arrived.length === journeys.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-4 rounded-lg border border-line bg-surface p-4">
        <label className="flex min-w-64 flex-1 flex-col gap-1">
          <span className="font-semibold">Message</span>
          <input value={message} maxLength={80} onChange={(e) => setMessage(e.target.value)} className="rounded-md border border-line bg-bg px-3 py-1.5 font-code" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Payload size</span>
          <select value={size} onChange={(e) => setSize(Number(e.target.value))} className="rounded-md border border-line bg-surface px-2 py-1.5">
            {[2, 4, 6, 8, 12].map((n) => (
              <option key={n} value={n}>
                {n} characters
              </option>
            ))}
          </select>
        </label>
        <button type="button" disabled={!message} onClick={send} className="rounded-md bg-accent px-4 py-1.5 font-semibold text-accent-fg disabled:opacity-40">
          Send {packets.length} packet{packets.length === 1 ? '' : 's'}
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-surface-2 text-left">
            <tr>
              <th className="px-2 py-1" colSpan={3}>
                Header
              </th>
              <th className="px-2 py-1">Payload</th>
              <th className="px-2 py-1">Trailer</th>
            </tr>
            <tr className="text-xs text-muted">
              <th className="px-2 font-normal">Destination address</th>
              <th className="px-2 font-normal">Packet number</th>
              <th className="px-2 font-normal">Originator’s address</th>
              <th className="px-2 font-normal">The data</th>
              <th className="px-2 font-normal">End of packet, error check</th>
            </tr>
          </thead>
          <tbody>
            {packets.map((p) => (
              <tr key={p.number} className="border-t border-line font-code">
                <td className="px-2 py-0.5">{p.destination}</td>
                <td className="px-2 py-0.5">
                  {p.number} of {p.total}
                </td>
                <td className="px-2 py-0.5">{p.originator}</td>
                <td className="px-2 py-0.5 whitespace-pre">“{p.payload}”</td>
                <td className="px-2 py-0.5">END · checksum {p.checksum}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <figure className="rounded-lg border border-line bg-surface p-3">
        <svg viewBox="0 0 720 360" className="h-auto w-full max-w-4xl" role="group" aria-label="Network of routers between the sender and the receiver. Each link is a button.">
          {LINKS.map((l) => {
            const a = node(l.a);
            const b = node(l.b);
            const state = states[l.id] ?? 'normal';
            const set = () => setStates((s) => ({ ...s, [l.id]: NEXT_STATE[state] }));
            return (
              <g
                key={l.id}
                role="button"
                tabIndex={0}
                aria-label={`Link ${l.a} to ${l.b}: ${STATE_LABEL[state]}. Press to change.`}
                onClick={set}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), set())}
                className="cursor-pointer"
              >
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={18} />
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={state === 'failed' ? 'var(--bad)' : state === 'congested' ? 'var(--warn)' : 'var(--wire-off)'}
                  strokeWidth={state === 'congested' ? 7 : 3}
                  strokeDasharray={state === 'failed' ? '6 6' : undefined}
                />
                {state === 'failed' && (
                  <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 + 6} textAnchor="middle" fontSize={20} fontWeight={700} fill="var(--bad)">
                    ✕
                  </text>
                )}
              </g>
            );
          })}
          {NODES.map((n) =>
            n.kind === 'router' ? (
              <g key={n.id}>
                <circle cx={n.x} cy={n.y} r={20} fill="var(--surface-2)" stroke="var(--text)" strokeWidth={1.5} />
                <text x={n.x} y={n.y + 5} textAnchor="middle" fontSize={15} fontWeight={700} fill="var(--text)">
                  {n.id}
                </text>
              </g>
            ) : (
              <g key={n.id}>
                <rect x={n.x - 42} y={n.y - 22} width={84} height={44} rx={6} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2} />
                <text x={n.x} y={n.y + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill="var(--text)">
                  {n.label}
                </text>
              </g>
            ),
          )}
          {journeys?.map((j) => {
            const p = positionAt(j, t);
            if (!p) return null;
            return (
              <g key={j.packet.number} transform={`translate(${p.x} ${p.y})`} pointerEvents="none">
                <rect x={-13} y={-11} width={26} height={22} rx={4} fill="var(--wire-on)" />
                <text y={5} textAnchor="middle" fontSize={13} fontWeight={700} fill="var(--surface)">
                  {j.packet.number}
                </text>
              </g>
            );
          })}
        </svg>
        <figcaption className="mt-1 text-sm text-muted">
          Click a link to make it congested (slow: a thick amber line), then broken (red ✕), then normal again. Each router sends each packet the quickest way it can see at that moment.
        </figcaption>
      </figure>

      {journeys && (
        <section aria-label="Receiver" className="space-y-2 rounded-lg border border-line bg-surface p-4">
          <h3 className="font-semibold">At the receiver</h3>
          <p className="flex flex-wrap items-center gap-1 text-sm">
            Arrived, in the order they came:
            {arrived.length === 0 && <span className="text-muted">none yet</span>}
            {arrived.map((n, i) => (
              <span key={n} className={`rounded px-1.5 font-code font-bold ${i > 0 && n < (arrived[i - 1] as number) ? 'bg-warn/20 text-warn' : 'bg-surface-2'}`}>
                {n}
              </span>
            ))}
          </p>
          {allIn && (
            <>
              <p className="text-sm">
                All {journeys.length} packets have arrived. Put in order by packet number: <span className="font-code">{[...arrived].sort((a, b) => a - b).join(' ')}</span>
              </p>
              <p>
                Message: <span className="font-code text-lg font-bold">“{reassemble(journeys.map((j) => j.packet))}”</span>
              </p>
              {arrived.some((n, i) => n !== i + 1) && <p className="text-sm text-warn">Some packets overtook others by taking a different route. The packet numbers in the headers let the receiver put them back in order.</p>}
            </>
          )}
          {undeliverable.length > 0 && <p className="text-sm text-bad">The receiver can’t be reached: every route is broken. The packets can’t be delivered until a link is repaired.</p>}
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">Routes taken</summary>
            <ul className="mt-1 font-code">
              {journeys.map((j) => (
                <li key={j.packet.number}>
                  Packet {j.packet.number}: {j.path.length ? j.path.join(' → ') : 'no route'}
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}
    </div>
  );
}
