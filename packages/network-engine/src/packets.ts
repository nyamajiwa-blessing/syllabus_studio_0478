/**
 * Packets and packet switching (syllabus 2.1.1).
 *
 * A message is split into packets. Each packet has a header (destination
 * address, packet number, originator's address), a payload and a trailer. The
 * packets may take different routes across the network and arrive out of
 * order; the receiver puts them back in order using the packet numbers.
 */
import { createRng } from '@ss/question-engine';

export const ORIGINATOR_ADDRESS = '192.168.1.10';
export const DESTINATION_ADDRESS = '203.0.113.7';

export interface Packet {
  number: number;
  total: number;
  destination: string;
  originator: string;
  payload: string;
  /** Error check carried in the trailer: the sum of the payload's character codes, mod 256. */
  checksum: number;
}

export function payloadChecksum(payload: string): number {
  let sum = 0;
  for (const ch of payload) sum += ch.codePointAt(0) ?? 0;
  return sum % 256;
}

export function makePackets(message: string, payloadSize: number, originator = ORIGINATOR_ADDRESS, destination = DESTINATION_ADDRESS): Packet[] {
  const chars = [...message];
  const parts: string[] = [];
  for (let i = 0; i < chars.length; i += payloadSize) parts.push(chars.slice(i, i + payloadSize).join(''));
  return parts.map((payload, i) => ({ number: i + 1, total: parts.length, destination, originator, payload, checksum: payloadChecksum(payload) }));
}

/** Put packets back in order by packet number and join the payloads. */
export function reassemble(packets: readonly Packet[]): string {
  return [...packets]
    .sort((a, b) => a.number - b.number)
    .map((p) => p.payload)
    .join('');
}

// ---- the network ------------------------------------------------------------------------------------

export interface NetworkNode {
  id: string;
  label: string;
  x: number;
  y: number;
  kind: 'computer' | 'router';
}

export interface Link {
  id: string;
  a: string;
  b: string;
  /** Time to cross the link when it is quiet. */
  delay: number;
}

export type LinkState = 'normal' | 'congested' | 'failed';

export const NODES: readonly NetworkNode[] = [
  { id: 'S', label: 'Sender', x: 60, y: 180, kind: 'computer' },
  { id: 'A', label: 'Router A', x: 200, y: 90, kind: 'router' },
  { id: 'B', label: 'Router B', x: 200, y: 270, kind: 'router' },
  { id: 'C', label: 'Router C', x: 360, y: 50, kind: 'router' },
  { id: 'D', label: 'Router D', x: 360, y: 180, kind: 'router' },
  { id: 'E', label: 'Router E', x: 360, y: 310, kind: 'router' },
  { id: 'F', label: 'Router F', x: 520, y: 100, kind: 'router' },
  { id: 'G', label: 'Router G', x: 520, y: 260, kind: 'router' },
  { id: 'R', label: 'Receiver', x: 660, y: 180, kind: 'computer' },
];

const L = (a: string, b: string, delay: number): Link => ({ id: `${a}-${b}`, a, b, delay });

export const LINKS: readonly Link[] = [L('S', 'A', 2), L('S', 'B', 2), L('A', 'C', 3), L('A', 'D', 2), L('B', 'D', 2), L('B', 'E', 3), L('C', 'F', 3), L('D', 'F', 2), L('D', 'G', 2), L('E', 'G', 3), L('F', 'R', 2), L('G', 'R', 2)];

/** How much slower a congested link is. */
export const CONGESTION_FACTOR = 4;

export interface Journey {
  packet: Packet;
  /** Nodes visited, from sender to receiver. Empty if no route exists. */
  path: string[];
  /** Time the packet reaches each node on the path. */
  times: number[];
  departs: number;
  /** Arrival time at the receiver, or null if it couldn't be delivered. */
  arrives: number | null;
}

function shortestPath(weights: Map<string, number>, from: string, to: string): string[] {
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  const todo = new Set(NODES.map((n) => n.id));
  while (todo.size) {
    let u: string | null = null;
    for (const n of todo) if (dist.has(n) && (u === null || (dist.get(n) as number) < (dist.get(u) as number))) u = n;
    if (u === null) break;
    todo.delete(u);
    if (u === to) break;
    for (const l of LINKS) {
      const w = weights.get(l.id);
      if (w === undefined) continue;
      const v = l.a === u ? l.b : l.b === u ? l.a : null;
      if (!v || !todo.has(v)) continue;
      // Packets only pass through routers, never through the other computer.
      if (v === 'S') continue;
      const d = (dist.get(u) as number) + w;
      if (d < (dist.get(v) ?? Infinity)) {
        dist.set(v, d);
        prev.set(v, u);
      }
    }
  }
  if (!dist.has(to)) return [];
  const path = [to];
  while (path[0] !== from) path.unshift(prev.get(path[0] as string) as string);
  return path;
}

export function linkBetween(a: string, b: string): Link | undefined {
  return LINKS.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));
}

/**
 * Send packets one after another. Each router picks the route that looks quickest
 * for that packet at that moment, so packets can take different routes and
 * overtake each other.
 */
export function sendPackets(packets: readonly Packet[], states: Readonly<Record<string, LinkState>>, seed: number, gap = 1): Journey[] {
  const rng = createRng(seed);
  return packets.map((packet, i) => {
    const departs = i * gap;
    // Each packet sees slightly different traffic, so routes vary.
    const weights = new Map<string, number>();
    for (const l of LINKS) {
      const state = states[l.id] ?? 'normal';
      if (state === 'failed') continue;
      weights.set(l.id, l.delay * (state === 'congested' ? CONGESTION_FACTOR : 1) * (0.7 + rng.next() * 0.9));
    }
    const path = shortestPath(weights, 'S', 'R');
    if (path.length === 0) return { packet, path, times: [], departs, arrives: null };
    const times = [departs];
    for (let k = 1; k < path.length; k++) {
      const link = linkBetween(path[k - 1] as string, path[k] as string) as Link;
      times.push((times[k - 1] as number) + (weights.get(link.id) as number));
    }
    return { packet, path, times, departs, arrives: times.at(-1) as number };
  });
}

/** Packet numbers in the order they reach the receiver. */
export function arrivalOrder(journeys: readonly Journey[]): number[] {
  return journeys
    .filter((j) => j.arrives !== null)
    .sort((a, b) => (a.arrives as number) - (b.arrives as number))
    .map((j) => j.packet.number);
}
