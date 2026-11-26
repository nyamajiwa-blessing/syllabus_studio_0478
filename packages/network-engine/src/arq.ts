/**
 * Automatic Repeat reQuest (syllabus 2.2.4), as a stop-and-wait timeline.
 *
 * The sender sends a packet and starts a timer. The receiver checks it (e.g.
 * with a checksum): if it is correct it sends a positive acknowledgement; if
 * it is corrupted it sends a negative acknowledgement. If the timer runs out
 * before any acknowledgement arrives, the sender sends the packet again.
 */

/** Time for a packet or acknowledgement to cross the network. */
export const TRAVEL = 2;
/** How long the sender waits for an acknowledgement before resending. */
export const TIMEOUT = 6;

/** What goes wrong with one transmission. */
export type Fault = 'lose' | 'corrupt' | 'lose-ack';

export type ArqEventKind = 'send' | 'arrive' | 'corrupt' | 'lost' | 'ack' | 'nak' | 'ack-arrive' | 'nak-arrive' | 'ack-lost' | 'timeout' | 'duplicate' | 'done';

export interface ArqEvent {
  t: number;
  kind: ArqEventKind;
  packet: number;
  /** Which transmission (0 = first) this event belongs to. */
  transmission: number;
  text: string;
}

/** A message crossing between the two sides, for drawing the timeline. */
export interface Flight {
  transmission: number;
  packet: number;
  kind: 'packet' | 'ack' | 'nak';
  from: 'sender' | 'receiver';
  start: number;
  end: number;
  /** Lost on the way (drawn as stopping half-way). */
  lost: boolean;
  corrupted: boolean;
}

export interface ArqTimeline {
  events: ArqEvent[];
  flights: Flight[];
  /** The time the sender is waiting until for each transmission's acknowledgement. */
  timers: { transmission: number; packet: number; start: number; end: number; stopped: number }[];
  end: number;
}

/**
 * Run stop-and-wait ARQ for `packets` packets. `faults` maps a transmission index
 * (counting every send, including resends) to what goes wrong with it.
 */
export function arqTimeline(packets: number, faults: ReadonlyMap<number, Fault>, maxTransmissions = 40): ArqTimeline {
  const events: ArqEvent[] = [];
  const flights: Flight[] = [];
  const timers: ArqTimeline['timers'] = [];
  const delivered = new Set<number>();
  let t = 0;
  let tx = 0;
  let packet = 1;
  while (packet <= packets && tx < maxTransmissions) {
    const fault = faults.get(tx);
    const p = packet;
    const resend = events.some((e) => e.kind === 'send' && e.packet === p);
    events.push({ t, kind: 'send', packet: p, transmission: tx, text: `${resend ? 'Packet ' + p + ' is sent again' : 'Packet ' + p + ' is sent'}, and the sender starts its timer.` });
    const arrive = t + TRAVEL;
    let next: number;
    let timerStop: number;
    if (fault === 'lose') {
      flights.push({ transmission: tx, packet: p, kind: 'packet', from: 'sender', start: t, end: arrive, lost: true, corrupted: false });
      events.push({ t: t + TRAVEL / 2, kind: 'lost', packet: p, transmission: tx, text: `Packet ${p} is lost on the way. The receiver never gets it, so it sends no acknowledgement.` });
      events.push({ t: t + TIMEOUT, kind: 'timeout', packet: p, transmission: tx, text: `Timeout: no acknowledgement for packet ${p} arrived in time, so the sender resends it.` });
      next = t + TIMEOUT;
      timerStop = next;
    } else if (fault === 'corrupt') {
      flights.push({ transmission: tx, packet: p, kind: 'packet', from: 'sender', start: t, end: arrive, lost: false, corrupted: true });
      flights.push({ transmission: tx, packet: p, kind: 'nak', from: 'receiver', start: arrive, end: arrive + TRAVEL, lost: false, corrupted: false });
      events.push({ t: arrive, kind: 'corrupt', packet: p, transmission: tx, text: `Packet ${p} arrives, but its checksum doesn't match: the data was corrupted. The receiver sends a negative acknowledgement.` });
      events.push({ t: arrive + TRAVEL, kind: 'nak-arrive', packet: p, transmission: tx, text: `The negative acknowledgement arrives, so the sender resends packet ${p} straight away.` });
      next = arrive + TRAVEL;
      timerStop = next;
    } else {
      const duplicate = delivered.has(p);
      delivered.add(p);
      events.push({
        t: arrive,
        kind: duplicate ? 'duplicate' : 'arrive',
        packet: p,
        transmission: tx,
        text: duplicate
          ? `Packet ${p} arrives again. The receiver already has it (same packet number), so it discards the copy, but sends a positive acknowledgement again.`
          : `Packet ${p} arrives and passes its error check. The receiver sends a positive acknowledgement.`,
      });
      flights.push({ transmission: tx, packet: p, kind: 'packet', from: 'sender', start: t, end: arrive, lost: false, corrupted: false });
      if (fault === 'lose-ack') {
        flights.push({ transmission: tx, packet: p, kind: 'ack', from: 'receiver', start: arrive, end: arrive + TRAVEL, lost: true, corrupted: false });
        events.push({ t: arrive + TRAVEL / 2, kind: 'ack-lost', packet: p, transmission: tx, text: `The acknowledgement for packet ${p} is lost on the way back.` });
        events.push({ t: t + TIMEOUT, kind: 'timeout', packet: p, transmission: tx, text: `Timeout: the sender didn't receive an acknowledgement for packet ${p}, so it resends it.` });
        next = t + TIMEOUT;
        timerStop = next;
      } else {
        flights.push({ transmission: tx, packet: p, kind: 'ack', from: 'receiver', start: arrive, end: arrive + TRAVEL, lost: false, corrupted: false });
        events.push({ t: arrive + TRAVEL, kind: 'ack-arrive', packet: p, transmission: tx, text: `The positive acknowledgement for packet ${p} arrives before the timeout. The sender stops the timer and moves on.` });
        next = arrive + TRAVEL;
        timerStop = next;
        packet++;
      }
    }
    timers.push({ transmission: tx, packet: p, start: t, end: t + TIMEOUT, stopped: timerStop });
    t = next;
    tx++;
  }
  if (packet > packets) events.push({ t, kind: 'done', packet: packets, transmission: tx - 1, text: `All ${packets} packets have arrived correctly and been acknowledged.` });
  events.sort((a, b) => a.t - b.t);
  return { events, flights, timers, end: t };
}

/** The first transmission that starts at or after time `t` (where a newly chosen fault would apply). */
export function nextTransmissionAfter(timeline: ArqTimeline, t: number): number | null {
  const sends = timeline.events.filter((e) => e.kind === 'send' && e.t >= t - 1e-9);
  return sends[0]?.transmission ?? null;
}
