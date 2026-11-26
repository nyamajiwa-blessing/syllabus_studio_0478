import { arqTimeline, nextTransmissionAfter, TIMEOUT, type ArqEventKind, type Fault, type Flight } from '@ss/network-engine';
import { useEffect, useRef, useState } from 'react';

const SENDER_X = 170;
const RECEIVER_X = 560;
const TOP = 50;
const PX_PER_UNIT = 26;
/** Simulated time units per second. */
const SPEED = 1.2;

const y = (t: number) => TOP + t * PX_PER_UNIT;

const FAULT_LABEL: Record<Fault, string> = { lose: 'Lose the next packet', corrupt: 'Corrupt the next packet', 'lose-ack': 'Lose the next acknowledgement' };
const FAULT_SHORT: Record<Fault, string> = { lose: 'lost', corrupt: 'corrupted', 'lose-ack': 'acknowledgement lost' };
const EVENT_CLASS: Partial<Record<ArqEventKind, string>> = { lost: 'text-bad', corrupt: 'text-bad', 'ack-lost': 'text-bad', timeout: 'text-warn', 'nak-arrive': 'text-warn', 'ack-arrive': 'text-good', done: 'text-good font-semibold' };

function FlightLine({ f, now }: { f: Flight; now: number }) {
  if (now <= f.start) return null;
  const x0 = f.from === 'sender' ? SENDER_X : RECEIVER_X;
  const x1 = f.from === 'sender' ? RECEIVER_X : SENDER_X;
  // Lost messages stop half-way.
  const stopAt = f.lost ? (f.start + f.end) / 2 : f.end;
  const frac = Math.min(1, (now - f.start) / (stopAt - f.start)) * (f.lost ? 0.5 : 1);
  const xEnd = x0 + (x1 - x0) * frac;
  const yEnd = y(f.start + (f.end - f.start) * frac);
  const colour = f.kind === 'packet' ? (f.corrupted ? 'var(--bad)' : 'var(--accent)') : f.kind === 'ack' ? 'var(--good)' : 'var(--warn)';
  const label = f.kind === 'packet' ? `Packet ${f.packet}${f.corrupted ? ' (corrupted)' : ''}` : f.kind === 'ack' ? `ACK ${f.packet}` : `NAK ${f.packet}`;
  const midT = Math.min(now, f.start + (stopAt - f.start) / 2);
  const midFrac = ((midT - f.start) / (f.end - f.start)) * 1;
  return (
    <g>
      <line x1={x0} y1={y(f.start)} x2={xEnd} y2={yEnd} stroke={colour} strokeWidth={3} markerEnd={frac >= (f.lost ? 0.5 : 1) && !f.lost ? `url(#arrow-${f.kind}${f.corrupted ? '-bad' : ''})` : undefined} />
      {f.lost && now >= stopAt && (
        <text x={xEnd} y={yEnd + 7} textAnchor="middle" fontSize={22} fontWeight={700} fill="var(--bad)">
          ✕
        </text>
      )}
      <text x={x0 + (x1 - x0) * midFrac} y={y(f.start + (f.end - f.start) * midFrac) - 7} textAnchor="middle" fontSize={12.5} fontWeight={600} fill={colour}>
        {label}
      </text>
    </g>
  );
}

/** 2.2.4: Automatic Repeat reQuest, with acknowledgements, timeouts and resending. */
export function ArqTool() {
  const [packets, setPackets] = useState(3);
  const [faults, setFaults] = useState<Map<number, Fault>>(() => new Map());
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const clock = useRef(0);
  const timeline = arqTimeline(packets, faults);
  const end = timeline.end;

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

  const jump = (to: number) => {
    clock.current = to;
    setT(to);
  };
  const restart = () => {
    setPlaying(false);
    jump(0);
  };
  const stepToNextEvent = () => {
    setPlaying(false);
    const next = timeline.events.find((e) => e.t > t + 1e-6);
    jump(next ? next.t : end);
  };
  const target = nextTransmissionAfter(timeline, t);
  const addFault = (f: Fault) => {
    if (target === null) return;
    setFaults((m) => new Map(m).set(target, f));
  };

  const shown = timeline.events.filter((e) => e.t <= t + 1e-6);
  const activeTimer = timeline.timers.find((tm) => tm.start <= t && t < tm.stopped);
  const height = y(end) + 40;
  const pending = [...faults.entries()].filter(([tx]) => !timeline.events.some((e) => e.kind === 'send' && e.transmission === tx && e.t <= t));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface p-3">
        <button type="button" disabled={t >= end} onClick={() => setPlaying((p) => !p)} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg disabled:opacity-40">
          {playing ? '❚❚ Pause' : '▶ Play'}
        </button>
        <button type="button" disabled={t >= end} onClick={stepToNextEvent} className="rounded-md border border-line px-3 py-1.5 text-sm font-medium disabled:opacity-40">
          Next event
        </button>
        <button type="button" onClick={restart} className="rounded-md border border-line px-3 py-1.5 text-sm font-medium">
          ↺ Restart
        </button>
        <button
          type="button"
          onClick={() => {
            setFaults(new Map());
            restart();
          }}
          className="rounded-md border border-line px-3 py-1.5 text-sm font-medium"
        >
          Clear problems
        </button>
        <label className="ml-auto flex items-center gap-1.5 text-sm">
          Packets
          <select
            value={packets}
            onChange={(e) => {
              setPackets(Number(e.target.value));
              setFaults(new Map());
              restart();
            }}
            className="rounded-md border border-line bg-surface px-2 py-1"
          >
            {[2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Cause a problem:</span>
        {(Object.keys(FAULT_LABEL) as Fault[]).map((f) => (
          <button key={f} type="button" disabled={target === null} onClick={() => addFault(f)} className="rounded-md border border-line px-3 py-1.5 text-sm disabled:opacity-40">
            ⚡ {FAULT_LABEL[f]}
          </button>
        ))}
        {pending.length > 0 && <span className="text-sm text-muted">Coming up: {pending.map(([tx, f]) => `send ${tx + 1} ${FAULT_SHORT[f]}`).join(', ')}</span>}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="max-h-[36rem] overflow-y-auto rounded-lg border border-line bg-surface p-2">
          <svg viewBox={`0 0 720 ${height}`} className="h-auto w-full" role="img" aria-label="ARQ timeline: time runs downwards, from the sender on the left to the receiver on the right.">
            <defs>
              {[
                ['packet', 'var(--accent)'],
                ['packet-bad', 'var(--bad)'],
                ['ack', 'var(--good)'],
                ['nak', 'var(--warn)'],
              ].map(([id, c]) => (
                <marker key={id} id={`arrow-${id}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0,0 L10,5 L0,10 z" fill={c} />
                </marker>
              ))}
            </defs>
            <text x={SENDER_X} y={24} textAnchor="middle" fontSize={16} fontWeight={700} fill="var(--text)">
              Sender
            </text>
            <text x={RECEIVER_X} y={24} textAnchor="middle" fontSize={16} fontWeight={700} fill="var(--text)">
              Receiver
            </text>
            <line x1={SENDER_X} x2={SENDER_X} y1={TOP} y2={height - 10} stroke="var(--muted)" strokeWidth={2} />
            <line x1={RECEIVER_X} x2={RECEIVER_X} y1={TOP} y2={height - 10} stroke="var(--muted)" strokeWidth={2} />
            {/* Timers on the sender's side */}
            {timeline.timers
              .filter((tm) => tm.start <= t)
              .map((tm) => (
                <g key={tm.transmission}>
                  <rect x={SENDER_X - 38} y={y(tm.start)} width={10} height={(Math.min(t, tm.end) - tm.start) * PX_PER_UNIT} fill="var(--warn)" opacity={0.18} />
                  <line x1={SENDER_X - 44} x2={SENDER_X - 22} y1={y(tm.end)} y2={y(tm.end)} stroke="var(--warn)" strokeDasharray="3 3" opacity={tm.stopped >= tm.end ? 1 : 0.35} />
                  {tm.stopped >= tm.end && t >= tm.end && (
                    <text x={SENDER_X - 50} y={y(tm.end) + 4} textAnchor="end" fontSize={12} fill="var(--warn)" fontWeight={700}>
                      timeout
                    </text>
                  )}
                </g>
              ))}
            {timeline.flights.map((f) => (
              <FlightLine key={`${f.transmission}-${f.kind}`} f={f} now={t} />
            ))}
            <line x1={40} x2={690} y1={y(t)} y2={y(t)} stroke="var(--accent)" strokeWidth={1} strokeDasharray="2 4" />
          </svg>
        </div>
        <div className="space-y-3">
          <div role="timer" aria-live="off" className="rounded-lg border border-line bg-surface p-3">
            <p className="text-sm text-muted">Sender’s timer</p>
            {activeTimer ? (
              <p className="text-2xl font-bold">
                Timeout in <span className="font-code">{Math.max(0, activeTimer.end - t).toFixed(1)}</span>
                <span className="ml-2 text-sm font-normal text-muted">(waiting for an acknowledgement of packet {activeTimer.packet}; the timeout is {TIMEOUT})</span>
              </p>
            ) : (
              <p className="text-lg">{t >= end ? 'Finished.' : 'Not running.'}</p>
            )}
          </div>
          <ol aria-label="What has happened" className="max-h-[28rem] space-y-1 overflow-y-auto rounded-lg border border-line bg-surface p-3 text-sm">
            {shown.length === 0 && <li className="text-muted">Press Play or Next event.</li>}
            {[...shown].reverse().map((e, i) => (
              <li key={`${e.t}-${e.kind}-${i}`} className={EVENT_CLASS[e.kind] ?? ''}>
                <span className="mr-1 font-code text-xs text-muted">t={e.t.toFixed(0)}</span>
                {e.text}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
