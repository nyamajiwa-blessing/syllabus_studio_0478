import {
  connect,
  createsCycle,
  evaluateCircuit,
  GEOMETRY as G,
  inputPinOffsets,
  moveGate,
  outputPinOffset,
  removeGate,
  type Bit,
  type Circuit,
  type Pin,
  type Source,
} from '@ss/logic-engine';
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { GateShape } from './GateShape';

interface Props {
  circuit: Circuit;
  /** Omit for a read-only circuit. */
  onChange?(c: Circuit): void;
  /** Input switch positions. */
  values: Readonly<Record<string, Bit>>;
  onToggleInput?(name: string): void;
  /** Colour wires by their value (live simulation). */
  live: boolean;
  selected?: string | null;
  onSelect?(id: string | null): void;
}

type Point = { x: number; y: number };

const sameSource = (a: Source | null, b: Source | null) =>
  !!a && !!b && a.kind === b.kind && (a.kind === 'input' ? a.name === (b as typeof a).name : a.id === (b as typeof a).id);

/**
 * Interactive circuit diagram. Click an output (right side of an input or gate),
 * then an input pin (left side of a gate, or the output lamp) to wire them.
 * Click a connected input pin to remove its wire. Drag gates to move them;
 * arrow keys move the selected gate and Delete removes it.
 */
export function CircuitCanvas({ circuit, onChange, values, onToggleInput, live, selected = null, onSelect }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [pending, setPending] = useState<Source | null>(null);
  const [pointer, setPointer] = useState<Point | null>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const editable = !!onChange;

  const evaluation = useMemo(() => evaluateCircuit(circuit, values), [circuit, values]);
  const byId = useMemo(() => new Map(circuit.gates.map((g) => [g.id, g])), [circuit.gates]);

  const toSvg = (e: { clientX: number; clientY: number }): Point => {
    const el = svg.current;
    const m = el?.getScreenCTM();
    if (!el || !m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  const inputPinPos = (name: string): Point => ({
    x: G.inputX + G.inputWidth + 8,
    y: G.inputY(circuit.inputs.indexOf(name), circuit.inputs.length),
  });
  const sourcePos = (s: Source): Point | null => {
    if (s.kind === 'input') return circuit.inputs.includes(s.name) ? inputPinPos(s.name) : null;
    const g = byId.get(s.id);
    if (!g) return null;
    const o = outputPinOffset();
    return { x: g.x + o.dx, y: g.y + o.dy };
  };
  const outputPinPos: Point = { x: G.outputX - 8, y: G.outputY() };
  const sourceValue = (s: Source): Bit | null => (s.kind === 'input' ? (values[s.name] ?? null) : (evaluation.gates.get(s.id) ?? null));

  const wire = (from: Point, to: Point) => {
    const bend = Math.max(30, Math.abs(to.x - from.x) / 2);
    return `M${from.x} ${from.y} C${from.x + bend} ${from.y} ${to.x - bend} ${to.y} ${to.x} ${to.y}`;
  };

  const clickSource = (s: Source) => {
    if (!editable) return;
    setMessage(null);
    setPending((p) => (sameSource(p, s) ? null : s));
  };

  const clickTarget = (pin: Pin) => {
    if (!onChange) return;
    const current = pin.kind === 'output' ? circuit.output : (byId.get(pin.id)?.inputs[pin.index] ?? null);
    if (!pending) {
      if (current) onChange(connect(circuit, null, pin));
      return;
    }
    if (pin.kind === 'gate' && (pending.kind === 'gate' && pending.id === pin.id)) {
      setMessage('A gate can’t feed its own input.');
      return;
    }
    if (pin.kind === 'gate' && createsCycle(circuit, pending, pin.id)) {
      setMessage('That wire would make a loop. Logic circuits in 0478 flow from the inputs to the output.');
      return;
    }
    onChange(connect(circuit, pending, pin));
    setPending(null);
  };

  const onGateKey = (e: KeyboardEvent, id: string) => {
    if (!onChange) return;
    const g = byId.get(id);
    if (!g) return;
    const step = e.shiftKey ? 2 : 10;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const move = moves[e.key];
    if (move) {
      e.preventDefault();
      onChange(moveGate(circuit, id, g.x + move[0], g.y + move[1]));
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onChange(removeGate(circuit, id));
      onSelect?.(null);
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    const p = toSvg(e);
    if (pending) setPointer(p);
    if (drag && onChange) onChange(moveGate(circuit, drag.id, p.x - drag.dx, p.y - drag.dy));
  };

  const wireStyle = (v: Bit | null) =>
    !live || v === null
      ? { stroke: 'var(--muted)', strokeWidth: 2.5 }
      : v === 1
        ? { stroke: 'var(--wire-on)', strokeWidth: 4 }
        : { stroke: 'var(--wire-off)', strokeWidth: 2.5, strokeDasharray: '7 5' };

  const pinCircle = (p: Point, active: boolean, onClick: () => void, label: string, key?: string) => (
    <g key={key} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onClick(); }} className={editable ? 'cursor-crosshair' : ''}>
      <circle cx={p.x} cy={p.y} r={11} fill="transparent" />
      <circle cx={p.x} cy={p.y} r={active ? 6.5 : 4.5} fill={active ? 'var(--accent)' : 'var(--surface)'} stroke="var(--text)" strokeWidth={1.5}>
        <title>{label}</title>
      </circle>
    </g>
  );

  const wires: { key: string; from: Point; to: Point; v: Bit | null }[] = [];
  for (const g of circuit.gates) {
    inputPinOffsets(g.type).forEach((o, i) => {
      const s = g.inputs[i];
      const from = s ? sourcePos(s) : null;
      if (s && from) wires.push({ key: `${g.id}:${i}`, from, to: { x: g.x + o.dx, y: g.y + o.dy }, v: sourceValue(s) });
    });
  }
  if (circuit.output) {
    const from = sourcePos(circuit.output);
    if (from) wires.push({ key: 'out', from, to: outputPinPos, v: sourceValue(circuit.output) });
  }
  const pendingFrom = pending ? sourcePos(pending) : null;

  return (
    <div className="space-y-1">
      <svg
        ref={svg}
        viewBox={`0 0 ${G.width} ${G.height}`}
        className="w-full touch-none rounded-lg border border-line bg-surface select-none"
        role="group"
        aria-label="Logic circuit"
        onPointerMove={onPointerMove}
        onPointerUp={() => setDrag(null)}
        onPointerLeave={() => setDrag(null)}
        onClick={() => {
          setPending(null);
          onSelect?.(null);
        }}
      >
        {/* Wires first, so gates and pins sit on top. */}
        {wires.map((w) => (
          <path key={w.key} d={wire(w.from, w.to)} fill="none" {...wireStyle(w.v)} />
        ))}
        {pendingFrom && pointer && <path d={wire(pendingFrom, pointer)} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="3 4" pointerEvents="none" />}

        {/* Input switches */}
        {circuit.inputs.map((name, i) => {
          const y = G.inputY(i, circuit.inputs.length);
          const v = values[name] ?? 0;
          return (
            <g key={name}>
              <g
                role={onToggleInput ? 'switch' : undefined}
                aria-checked={onToggleInput ? v === 1 : undefined}
                aria-label={`Input ${name}`}
                tabIndex={onToggleInput ? 0 : undefined}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleInput?.(name);
                }}
                onKeyDown={(e) => {
                  if (onToggleInput && (e.key === ' ' || e.key === 'Enter')) {
                    e.preventDefault();
                    onToggleInput(name);
                  }
                }}
                className={onToggleInput ? 'cursor-pointer' : ''}
              >
                <rect
                  x={G.inputX}
                  y={y - G.inputHeight / 2}
                  width={G.inputWidth}
                  height={G.inputHeight}
                  rx={6}
                  fill={live && v ? 'var(--wire-on)' : 'var(--surface-2)'}
                  stroke="var(--text)"
                  strokeWidth={1.5}
                />
                <text x={G.inputX + 14} y={y + 6} fontSize={17} fontWeight={700} fill={live && v ? 'var(--surface)' : 'var(--text)'} fontFamily="var(--font-code)">
                  {name}
                </text>
                {live && (
                  <text x={G.inputX + 31} y={y + 6} fontSize={15} fill={v ? 'var(--surface)' : 'var(--text)'} fontFamily="var(--font-code)">
                    {v}
                  </text>
                )}
              </g>
              <line x1={G.inputX + G.inputWidth} y1={y} x2={G.inputX + G.inputWidth + 8} y2={y} stroke="var(--text)" strokeWidth={2} />
              {editable && pinCircle(inputPinPos(name), sameSource(pending, { kind: 'input', name }), () => clickSource({ kind: 'input', name }), `Output of input ${name}`)}
            </g>
          );
        })}

        {/* Gates */}
        {circuit.gates.map((g) => {
          const isSelected = selected === g.id;
          const out = outputPinOffset();
          return (
            <g key={g.id}>
              <g
                transform={`translate(${g.x} ${g.y})`}
                tabIndex={editable ? 0 : undefined}
                role={editable ? 'button' : undefined}
                aria-label={`Gate ${g.label}, ${g.type}${isSelected ? ', selected' : ''}`}
                onKeyDown={(e) => onGateKey(e, g.id)}
                onFocus={() => onSelect?.(g.id)}
                onPointerDown={(e) => {
                  if (!editable) return;
                  e.stopPropagation();
                  onSelect?.(g.id);
                  const p = toSvg(e);
                  setDrag({ id: g.id, dx: p.x - g.x, dy: p.y - g.y });
                }}
                onClick={(e) => e.stopPropagation()}
                className={editable ? 'cursor-move text-fg outline-none' : 'text-fg'}
              >
                {isSelected && <rect x={-6} y={-6} width={G.gateWidth + 12} height={G.gateHeight + 12} rx={6} fill="var(--accent)" opacity={0.12} stroke="var(--accent)" />}
                <GateShape type={g.type} />
                <text x={G.gateWidth / 2 - 4} y={-4} fontSize={13} fill="var(--muted)" fontFamily="var(--font-sans)">
                  {g.label}
                </text>
              </g>
              {editable &&
                inputPinOffsets(g.type).map((o, i) =>
                  pinCircle(
                    { x: g.x + o.dx, y: g.y + o.dy },
                    false,
                    () => clickTarget({ kind: 'gate', id: g.id, index: i }),
                    `Input ${i + 1} of gate ${g.label}${g.inputs[i] ? ' (click to disconnect)' : ''}`,
                    `in${i}`,
                  ),
                )}
              {editable &&
                pinCircle(
                  { x: g.x + out.dx, y: g.y + out.dy },
                  sameSource(pending, { kind: 'gate', id: g.id }),
                  () => clickSource({ kind: 'gate', id: g.id }),
                  `Output of gate ${g.label}`,
                )}
            </g>
          );
        })}

        {/* Output lamp */}
        <g>
          <line x1={G.outputX - 8} y1={G.outputY()} x2={G.outputX + 2} y2={G.outputY()} stroke="var(--text)" strokeWidth={2} />
          <circle
            cx={G.outputX + 22}
            cy={G.outputY()}
            r={20}
            fill={live && evaluation.output === 1 ? 'var(--wire-on)' : 'var(--surface-2)'}
            stroke="var(--text)"
            strokeWidth={1.5}
          />
          <text x={G.outputX + 15} y={G.outputY() + 6} fontSize={17} fontWeight={700} fill={live && evaluation.output === 1 ? 'var(--surface)' : 'var(--text)'} fontFamily="var(--font-code)">
            {circuit.outputName}
          </text>
          {live && (
            <text x={G.outputX + 8} y={G.outputY() + 40} fontSize={14} fill="var(--text)" fontFamily="var(--font-code)">
              {circuit.outputName} = {evaluation.output ?? '?'}
            </text>
          )}
          {editable && pinCircle(outputPinPos, false, () => clickTarget({ kind: 'output' }), `Output ${circuit.outputName}${circuit.output ? ' (click to disconnect)' : ''}`)}
        </g>
      </svg>
      {editable && (
        <p className="text-xs text-muted" role="status">
          {message ??
            (pending
              ? 'Now click an input pin (left side of a gate) or the output lamp to connect. Click empty space to cancel.'
              : 'Click an output pin, then an input pin, to add a wire. Click a connected input pin to remove its wire. Drag gates to move them.')}
        </p>
      )}
    </div>
  );
}
