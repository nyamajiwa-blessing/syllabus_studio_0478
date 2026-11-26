import { applyGate, type Bit, type Expr, type GateType } from './expression';

/** Where a gate input or the circuit output gets its signal from. */
export type Source = { kind: 'input'; name: string } | { kind: 'gate'; id: string };

export interface Gate {
  id: string;
  type: GateType;
  /** Label for intermediate truth-table columns, e.g. P, Q, R. */
  label: string;
  /** Top-left corner on the canvas. */
  x: number;
  y: number;
  /** One entry per input pin: one for NOT, two for every other gate. */
  inputs: (Source | null)[];
}

export interface Circuit {
  /** Circuit inputs, in order, e.g. ['A', 'B', 'C'] (at most three). */
  inputs: string[];
  outputName: string;
  gates: Gate[];
  output: Source | null;
}

/** Canvas geometry shared by the layout and the drawing code. */
export const GEOMETRY = {
  width: 820,
  height: 380,
  gateWidth: 70,
  gateHeight: 50,
  inputX: 20,
  inputWidth: 44,
  inputHeight: 32,
  outputX: 760,
  /** Vertical position of each input switch's centre. */
  inputY: (index: number, count: number) => (GEOMETRY.height / (count + 1)) * (index + 1),
  outputY: () => GEOMETRY.height / 2,
} as const;

const LABELS = 'PQRSTUVWYZ';

export function pinCount(type: GateType): number {
  return type === 'NOT' ? 1 : 2;
}

/** Offsets of a gate's input pins from its top-left corner. */
export function inputPinOffsets(type: GateType): { dx: number; dy: number }[] {
  return type === 'NOT'
    ? [{ dx: 0, dy: GEOMETRY.gateHeight / 2 }]
    : [
        { dx: 0, dy: 15 },
        { dx: 0, dy: GEOMETRY.gateHeight - 15 },
      ];
}

export function outputPinOffset(): { dx: number; dy: number } {
  return { dx: GEOMETRY.gateWidth, dy: GEOMETRY.gateHeight / 2 };
}

export function emptyCircuit(inputs: string[] = ['A', 'B'], outputName = 'X'): Circuit {
  return { inputs, outputName, gates: [], output: null };
}

/** Add a gate with the next free id and label. */
export function addGate(c: Circuit, type: GateType, x: number, y: number): Circuit {
  const used = new Set(c.gates.map((g) => g.label));
  const label = [...LABELS].find((l) => !used.has(l)) ?? `G${c.gates.length + 1}`;
  let n = c.gates.length + 1;
  while (c.gates.some((g) => g.id === `g${n}`)) n++;
  const gate: Gate = { id: `g${n}`, type, label, x, y, inputs: Array.from({ length: pinCount(type) }, () => null) };
  return { ...c, gates: [...c.gates, gate] };
}

/** Remove a gate and every wire to or from it. */
export function removeGate(c: Circuit, id: string): Circuit {
  const drop = (s: Source | null) => (s?.kind === 'gate' && s.id === id ? null : s);
  return {
    ...c,
    gates: c.gates.filter((g) => g.id !== id).map((g) => ({ ...g, inputs: g.inputs.map(drop) })),
    output: drop(c.output),
  };
}

export type Pin = { kind: 'gate'; id: string; index: number } | { kind: 'output' };

/** Connect a source to a gate input pin or the circuit output, replacing any existing wire. */
export function connect(c: Circuit, source: Source | null, pin: Pin): Circuit {
  if (pin.kind === 'output') return { ...c, output: source };
  return {
    ...c,
    gates: c.gates.map((g) => (g.id === pin.id ? { ...g, inputs: g.inputs.map((s, i) => (i === pin.index ? source : s)) } : g)),
  };
}

export function moveGate(c: Circuit, id: string, x: number, y: number): Circuit {
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)));
  return {
    ...c,
    gates: c.gates.map((g) =>
      g.id === id
        ? { ...g, x: clamp(x, GEOMETRY.width - GEOMETRY.gateWidth), y: clamp(y, GEOMETRY.height - GEOMETRY.gateHeight) }
        : g,
    ),
  };
}

/** Would wiring `source` into gate `targetId` create a loop? */
export function createsCycle(c: Circuit, source: Source, targetId: string): boolean {
  if (source.kind !== 'gate') return false;
  const byId = new Map(c.gates.map((g) => [g.id, g]));
  const seen = new Set<string>();
  const reaches = (id: string): boolean => {
    if (id === targetId) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return (byId.get(id)?.inputs ?? []).some((s) => s?.kind === 'gate' && reaches(s.id));
  };
  return reaches(source.id);
}

export interface CircuitValues {
  /** Each gate's output, or null when it can't be worked out (an input isn't connected). */
  gates: Map<string, Bit | null>;
  output: Bit | null;
}

export function evaluateCircuit(c: Circuit, values: Readonly<Record<string, Bit>>): CircuitValues {
  const byId = new Map(c.gates.map((g) => [g.id, g]));
  const memo = new Map<string, Bit | null>();
  const visiting = new Set<string>();

  const sourceValue = (s: Source | null): Bit | null => {
    if (!s) return null;
    if (s.kind === 'input') return values[s.name] ?? null;
    return gateValue(s.id);
  };
  const gateValue = (id: string): Bit | null => {
    if (memo.has(id)) return memo.get(id) as Bit | null;
    const g = byId.get(id);
    if (!g || visiting.has(id)) return null;
    visiting.add(id);
    const ins = g.inputs.map(sourceValue);
    visiting.delete(id);
    const v = ins.some((x) => x === null) ? null : applyGate(g.type, ins[0] as Bit, ins[1] as Bit);
    memo.set(id, v);
    return v;
  };

  for (const g of c.gates) gateValue(g.id);
  return { gates: memo, output: sourceValue(c.output) };
}

export type ToExpressionResult = { ok: true; expr: Expr } | { ok: false; problem: string };

/** Read a circuit back as an expression, following wires back from the output. */
export function circuitToExpression(c: Circuit): ToExpressionResult {
  const byId = new Map(c.gates.map((g) => [g.id, g]));
  const stack = new Set<string>();

  const fromSource = (s: Source | null, where: string): Expr => {
    if (!s) throw new Error(where);
    if (s.kind === 'input') return { k: 'input', name: s.name };
    const g = byId.get(s.id);
    if (!g) throw new Error(where);
    if (stack.has(g.id)) throw new Error(`Gate ${g.label} is part of a loop`);
    stack.add(g.id);
    const pinName = (i: number) => (g.type === 'NOT' ? 'input' : i === 0 ? 'top input' : 'bottom input');
    const ins = g.inputs.map((x, i) => fromSource(x, `The ${pinName(i)} of gate ${g.label} (${g.type}) isn't connected`));
    stack.delete(g.id);
    return g.type === 'NOT'
      ? { k: 'not', operand: ins[0] as Expr }
      : { k: 'gate', op: g.type, left: ins[0] as Expr, right: ins[1] as Expr };
  };

  try {
    return { ok: true, expr: fromSource(c.output, `The output ${c.outputName} isn't connected to anything`) };
  } catch (e) {
    return { ok: false, problem: (e as Error).message };
  }
}

/** Gates whose output doesn't lead to the circuit output. */
export function unusedGates(c: Circuit): Gate[] {
  const byId = new Map(c.gates.map((g) => [g.id, g]));
  const used = new Set<string>();
  const walk = (s: Source | null) => {
    if (s?.kind !== 'gate' || used.has(s.id)) return;
    used.add(s.id);
    byId.get(s.id)?.inputs.forEach(walk);
  };
  walk(c.output);
  return c.gates.filter((g) => !used.has(g.id));
}

/**
 * Build a circuit for an expression, one gate per operator, laid out left to
 * right by depth so wires flow from the inputs to the output.
 */
export function expressionToCircuit(e: Expr, inputs: string[], outputName = 'X'): Circuit {
  let circuit = emptyCircuit(inputs, outputName);
  const depthOf = new Map<string, number>();
  const childrenOf = new Map<string, Source[]>();

  const build = (x: Expr): { source: Source; depth: number } => {
    if (x.k === 'input') return { source: { kind: 'input', name: x.name }, depth: 0 };
    const kids = x.k === 'not' ? [build(x.operand)] : [build(x.left), build(x.right)];
    const type: GateType = x.k === 'not' ? 'NOT' : x.op;
    circuit = addGate(circuit, type, 0, 0);
    const gate = circuit.gates[circuit.gates.length - 1] as Gate;
    gate.inputs = kids.map((k) => k.source);
    const depth = Math.max(...kids.map((k) => k.depth)) + 1;
    depthOf.set(gate.id, depth);
    childrenOf.set(gate.id, kids.map((k) => k.source));
    return { source: { kind: 'gate', id: gate.id }, depth };
  };

  const root = build(e);
  circuit.output = root.source;

  // Columns by depth; rows ordered by the average height of each gate's inputs.
  const maxDepth = Math.max(0, ...depthOf.values());
  const columnGap = maxDepth > 0 ? Math.min(150, (GEOMETRY.outputX - 110 - GEOMETRY.gateWidth) / maxDepth) : 0;
  const centreY = new Map<string, number>();
  const sourceY = (s: Source) =>
    s.kind === 'input' ? GEOMETRY.inputY(inputs.indexOf(s.name), inputs.length) : (centreY.get(s.id) ?? GEOMETRY.height / 2);

  const sourceDepth = (s: Source) => (s.kind === 'input' ? 0 : (depthOf.get(s.id) ?? 0));
  const minY = GEOMETRY.gateHeight / 2 + 5;
  const maxY = GEOMETRY.height - GEOMETRY.gateHeight / 2 - 5;
  const clampY = (y: number) => Math.max(minY, Math.min(maxY, y));

  for (let d = 1; d <= maxDepth; d++) {
    const column = circuit.gates.filter((g) => depthOf.get(g.id) === d);

    // Feed each gate's top pin from the higher source, so its two wires don't cross.
    for (const g of column) {
      const [a, b] = g.inputs;
      if (a && b && sourceY(a) > sourceY(b)) g.inputs = [b, a];
    }

    // Wires that pass straight through this column on their way to a later gate.
    const passing = circuit.gates
      .filter((h) => (depthOf.get(h.id) ?? 0) > d)
      .flatMap((h) => h.inputs.filter((s): s is Source => !!s && sourceDepth(s) < d))
      .map(sourceY);

    const wanted = column.map((g) => {
      const ys = (childrenOf.get(g.id) ?? []).map(sourceY);
      let y = ys.reduce((a, b) => a + b, 0) / ys.length;
      // Step aside from a passing wire rather than sit on top of it.
      const clash = passing.find((p) => Math.abs(p - y) < 40);
      if (clash !== undefined) {
        const up = clampY(clash - 45);
        const down = clampY(clash + 45);
        y = Math.abs(up - y) <= Math.abs(down - y) && Math.abs(up - clash) >= 40 ? up : down;
      }
      return { g, y };
    });
    wanted.sort((a, b) => a.y - b.y);

    // Keep gates at least 75 apart, then centre the column on where it wants to be.
    const minGap = 75;
    const placed: number[] = [];
    for (const w of wanted) placed.push(placed.length ? Math.max(w.y, (placed[placed.length - 1] as number) + minGap) : w.y);
    const shift = wanted.length > 1 ? wanted.reduce((s, w, i) => s + (w.y - (placed[i] as number)), 0) / wanted.length : 0;
    wanted.forEach((w, i) => {
      const cy = clampY((placed[i] as number) + shift);
      centreY.set(w.g.id, cy);
      w.g.x = Math.round(110 + (d - 1) * columnGap);
      w.g.y = Math.round(cy - GEOMETRY.gateHeight / 2);
    });
  }
  return circuit;
}
