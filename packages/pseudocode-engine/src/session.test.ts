import { describe, expect, it } from 'vitest';
import { compile, Session, type ExecEvent } from './index';

function session(src: string, options = {}) {
  const { program, canRun, diagnostics } = compile(src);
  if (!program || !canRun) throw new Error(diagnostics.map((d) => d.message).join('\n'));
  return new Session(program, options);
}

const PROGRAM = `PROCEDURE Greet(Name : STRING)
  OUTPUT "Hello ", Name
  OUTPUT "Bye"
ENDPROCEDURE
DECLARE X : INTEGER
X ← 1
CALL Greet("Ada")
X ← 2
OUTPUT X`;

describe('Session stepping', () => {
  it('step-into stops before each statement, entering procedures', () => {
    const s = session(PROGRAM);
    const lines: (number | null)[] = [];
    while (s.resume('step-into') === 'paused') lines.push(s.currentLine);
    expect(lines).toEqual([5, 6, 7, 2, 3, 8, 9]);
    expect(s.status).toBe('finished');
    expect(s.output()).toEqual(['Hello Ada', 'Bye', '2']);
  });

  it('step-over runs a CALL as one step', () => {
    const s = session(PROGRAM);
    const lines: (number | null)[] = [];
    while (s.resume('step-over') === 'paused') lines.push(s.currentLine);
    expect(lines).toEqual([5, 6, 7, 8, 9]);
  });

  it('step-out finishes the current procedure', () => {
    const s = session(PROGRAM);
    s.breakpoints.add(2);
    expect(s.resume('run')).toBe('paused');
    expect(s.currentLine).toBe(2);
    expect(s.callStack().map((f) => f.routine)).toEqual(['Greet', 'Main program']);
    expect(s.variables().find((v) => v.name === 'Name')).toMatchObject({ scope: 'Greet', value: 'Ada' });
    s.breakpoints.clear();
    expect(s.resume('step-out')).toBe('paused');
    expect(s.currentLine).toBe(8);
  });

  it('pauses at breakpoints each time a loop reaches them', () => {
    const s = session('DECLARE I : INTEGER\nFOR I ← 1 TO 3\n  OUTPUT I\nNEXT I');
    s.breakpoints.add(3);
    const outputs: number[] = [];
    while (s.resume('run') === 'paused') outputs.push(s.output().length);
    expect(outputs).toEqual([0, 1, 2]);
  });

  it('waits for INPUT and continues once it is provided', () => {
    const s = session('DECLARE N : INTEGER\nINPUT N\nOUTPUT N * 2');
    expect(s.resume('run')).toBe('awaiting-input');
    expect(s.inputTarget).toBe('N');
    s.provideInput('21');
    expect(s.resume('run')).toBe('finished');
    expect(s.output()).toEqual(['42']);
    expect(s.console.map((l) => l.kind)).toEqual(['input', 'output', 'info']);
  });

  it('runs in chunks when given a step budget', () => {
    const s = session('DECLARE I : INTEGER\nFOR I ← 1 TO 100\nNEXT I');
    let chunks = 0;
    while (s.resume('run', 10) === 'running') chunks++;
    expect(s.status).toBe('finished');
    expect(chunks).toBeGreaterThan(5);
  });

  it('reports runtime errors with their line and stops', () => {
    const s = session('DECLARE A : ARRAY[1:2] OF INTEGER\nA[3] ← 1');
    expect(s.resume('run')).toBe('error');
    expect(s.error).toMatchObject({ line: 2, source: 'runtime' });
    expect(s.currentLine).toBe(2);
  });

  it('shows arrays and highlights the last assignment', () => {
    const s = session('DECLARE A : ARRAY[1:3] OF INTEGER\nA[2] ← 5\nOUTPUT "x"');
    s.breakpoints.add(3);
    s.resume('run');
    expect(s.variables()).toEqual([
      { scope: 'Main program', name: 'A', type: 'INTEGER', kind: 'array', bounds: [{ lower: 1, upper: 3 }], cells: [undefined, '5', undefined] },
    ]);
    expect(s.lastAssigned).toEqual({ scope: 'Main program', name: 'A', indices: [2] });
  });

  it('warns about files left open', () => {
    const s = session('OPENFILE "Log.txt" FOR WRITE');
    s.resume('run');
    expect(s.console.some((l) => l.kind === 'info' && l.text.includes('"Log.txt" was still open'))).toBe(true);
  });

  it('reports every event for the trace engine', () => {
    const events: ExecEvent[] = [];
    const s = session('DECLARE X : INTEGER\nX ← 4\nOUTPUT X', { onEvent: (e: ExecEvent) => events.push(e) });
    s.resume('run');
    expect(events.map((e) => e.kind)).toEqual(['step', 'step', 'assign', 'step', 'output']);
  });
});

describe('performance', () => {
  it('runs a 10,000-iteration loop in well under a second', () => {
    const s = session(`
DECLARE Total : INTEGER
DECLARE I : INTEGER
Total ← 0
FOR I ← 1 TO 10000
  IF I MOD 2 = 0 THEN
    Total ← Total + I
  ENDIF
NEXT I
OUTPUT Total`);
    const start = Date.now();
    s.resume('run');
    const ms = Date.now() - start;
    expect(s.output()).toEqual(['25005000']);
    expect(ms).toBeLessThan(1000);
  });
});
