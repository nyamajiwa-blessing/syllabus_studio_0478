import type { BaseType, Expr, Program, Routine, Stmt, Target } from './ast';
import { RuntimeError } from './errors';
import { FileError, VirtualFileSystem } from './files';
import { LIBRARY_ROUTINES } from './lexer';
import {
  binaryOp,
  bool,
  convertForStore,
  describeValue,
  formatValue,
  inferInput,
  int,
  isNumeric,
  isText,
  parseInputAs,
  real,
  str,
  valuesEqual,
  ValueError,
  type Value,
} from './values';

/**
 * Everything the evaluator reports while it runs. The session uses these to
 * drive stepping, the console and the variables panel; the trace engine (M2)
 * uses them to build trace tables.
 */
export type ExecEvent =
  /** About to execute the statement on `line`. `depth` is 0 in the main program. */
  | { kind: 'step'; line: number; depth: number }
  /** Waiting for INPUT. Resume the generator with the typed text. */
  | { kind: 'input'; line: number; target: string }
  | { kind: 'output'; line: number; text: string }
  | { kind: 'assign'; line: number; name: string; indices?: number[]; value: Value; scope: string }
  | { kind: 'call'; line: number; name: string }
  | { kind: 'return'; line: number; name: string; value?: Value }
  | { kind: 'file'; line: number; name: string; action: 'open-read' | 'open-write' | 'read' | 'write' | 'close' };

export type Exec<T = void> = Generator<ExecEvent, T, string | undefined>;

export interface ScalarVar {
  kind: 'scalar';
  name: string;
  type: BaseType;
  constant: boolean;
  value?: Value;
}

export interface ArrayVar {
  kind: 'array';
  name: string;
  type: BaseType;
  bounds: { lower: number; upper: number }[];
  cells: (Value | undefined)[];
}

export type Binding = ScalarVar | ArrayVar;

export interface Frame {
  /** "Main program" or the routine's name. */
  routine: string;
  vars: Map<string, Binding>;
  /** Line of the CALL (or expression) that started this frame. */
  callLine: number;
}

export interface EvaluatorOptions {
  files?: VirtualFileSystem;
  /** Source of RANDOM(); injectable for repeatable tests. Must return a number in [0, 1]. */
  random?: () => number;
  /** Allow assigning to undeclared variables (their type comes from the first value). */
  implicitDeclarations?: boolean;
  maxCallDepth?: number;
  maxArrayCells?: number;
}

export const MAIN_PROGRAM = 'Main program';

class ReturnSignal {
  constructor(
    readonly value: Value,
    readonly line: number,
  ) {}
}

const key = (name: string) => name.toLowerCase();

export class Evaluator {
  readonly files: VirtualFileSystem;
  readonly frames: Frame[];
  private readonly routines = new Map<string, Routine>();
  private readonly random: () => number;
  private readonly implicit: boolean;
  private readonly maxCallDepth: number;
  private readonly maxArrayCells: number;

  constructor(options: EvaluatorOptions = {}) {
    this.files = options.files ?? new VirtualFileSystem();
    this.random = options.random ?? Math.random;
    this.implicit = options.implicitDeclarations ?? false;
    this.maxCallDepth = options.maxCallDepth ?? 200;
    this.maxArrayCells = options.maxArrayCells ?? 100_000;
    this.frames = [{ routine: MAIN_PROGRAM, vars: new Map(), callLine: 0 }];
  }

  get depth(): number {
    return this.frames.length - 1;
  }

  get globals(): Frame {
    return this.frames[0] as Frame;
  }

  private get frame(): Frame {
    return this.frames[this.frames.length - 1] as Frame;
  }

  *run(program: Program): Exec {
    for (const s of program.body) {
      if (s.k === 'procedure' || s.k === 'function') this.routines.set(key(s.name.name), s);
    }
    try {
      yield* this.block(program.body);
    } catch (e) {
      if (e instanceof ReturnSignal) throw new RuntimeError('RETURN can only be used inside a FUNCTION', e.line);
      throw e;
    }
  }

  lookup(name: string): Binding | undefined {
    return this.frame.vars.get(key(name)) ?? this.globals.vars.get(key(name));
  }

  // ---- statements ----------------------------------------------------------

  private *block(stmts: readonly Stmt[]): Exec {
    for (const s of stmts) yield* this.stmt(s);
  }

  private *stmt(s: Stmt): Exec {
    if (s.k === 'procedure' || s.k === 'function') return; // definitions don't run on their own
    yield { kind: 'step', line: s.line, depth: this.depth };

    switch (s.k) {
      case 'declare':
        for (const n of s.names) this.declare(n.name, s, n.line);
        return;

      case 'constant':
        this.define(s.name.name, s.line, {
          kind: 'scalar',
          name: s.name.name,
          type: s.value.type,
          constant: true,
          value: literalValue(s.value),
        });
        return;

      case 'assign': {
        const value = yield* this.eval(s.value);
        yield* this.store(s.target, value, s.line);
        return;
      }

      case 'input': {
        const text = yield { kind: 'input', line: s.line, target: targetLabel(s.target) };
        if (text === undefined) throw new RuntimeError('The program stopped while waiting for input', s.line);
        const type = this.targetType(s.target);
        const value = this.wrap(s.line, () =>
          type ? parseInputAs(text, type, targetLabel(s.target)) : inferInput(text),
        );
        yield* this.store(s.target, value, s.line);
        return;
      }

      case 'output': {
        const parts: string[] = [];
        for (const e of s.values) parts.push(formatValue(yield* this.eval(e)));
        yield { kind: 'output', line: s.line, text: parts.join('') };
        return;
      }

      case 'if':
        if (yield* this.condition(s.cond, 'IF condition', s.line)) yield* this.block(s.then);
        else if (s.else) yield* this.block(s.else);
        return;

      case 'case': {
        const subject = yield* this.eval(s.subject);
        // Cases are tested in order; the first match wins.
        for (const branch of s.branches) {
          if (valuesEqual(subject, literalValue(branch.value))) {
            yield* this.block(branch.body);
            return;
          }
        }
        if (s.otherwise) yield* this.block(s.otherwise.body);
        return;
      }

      case 'for':
        yield* this.forLoop(s);
        return;

      case 'repeat':
        for (;;) {
          yield* this.block(s.body);
          yield { kind: 'step', line: s.untilLine, depth: this.depth };
          if (yield* this.condition(s.until, 'UNTIL condition', s.untilLine)) return;
        }

      case 'while':
        while (yield* this.condition(s.cond, 'WHILE condition', s.line)) {
          yield* this.block(s.body);
          yield { kind: 'step', line: s.line, depth: this.depth };
        }
        return;

      case 'call': {
        const routine = this.routines.get(key(s.name.name));
        if (!routine) throw new RuntimeError(`There is no procedure called ${s.name.name}`, s.line);
        yield* this.callRoutine(routine, s.args, s.line);
        return;
      }

      case 'return': {
        const value = yield* this.eval(s.value);
        throw new ReturnSignal(value, s.line);
      }

      case 'openfile': {
        const name = yield* this.fileName(s.file, s.line);
        this.wrap(s.line, () => this.files.open(name, s.mode));
        yield { kind: 'file', line: s.line, name, action: s.mode === 'READ' ? 'open-read' : 'open-write' };
        return;
      }

      case 'readfile': {
        const name = yield* this.fileName(s.file, s.line);
        const text = this.wrap(s.line, () => this.files.readLine(name));
        yield { kind: 'file', line: s.line, name, action: 'read' };
        const type = this.targetType(s.target);
        const value = this.wrap(s.line, () => (type ? parseInputAs(text, type, targetLabel(s.target)) : str(text)));
        yield* this.store(s.target, value, s.line);
        return;
      }

      case 'writefile': {
        const name = yield* this.fileName(s.file, s.line);
        const text = formatValue(yield* this.eval(s.value));
        this.wrap(s.line, () => this.files.writeLine(name, text));
        yield { kind: 'file', line: s.line, name, action: 'write' };
        return;
      }

      case 'closefile': {
        const name = yield* this.fileName(s.file, s.line);
        this.wrap(s.line, () => this.files.close(name));
        yield { kind: 'file', line: s.line, name, action: 'close' };
        return;
      }
    }
  }

  private *forLoop(s: Extract<Stmt, { k: 'for' }>): Exec {
    const start = yield* this.wholeNumber(s.start, 'start value', s.line);
    const end = yield* this.wholeNumber(s.end, 'end value', s.line);
    const step = s.step ? yield* this.wholeNumber(s.step, 'STEP', s.line) : 1;
    if (step === 0) throw new RuntimeError('STEP 0 would never reach the end value', s.line);

    const counter: Target = { k: 'name', ...s.counter };
    const inRange = (v: number) => (step > 0 ? v <= end : v >= end);
    // A loop whose start is already past its end runs zero times.
    if (!inRange(start)) return;

    yield* this.store(counter, int(start), s.line);
    for (;;) {
      yield* this.block(s.body);
      yield { kind: 'step', line: s.nextLine, depth: this.depth };
      const current = this.lookup(s.counter.name);
      const value = current?.kind === 'scalar' && current.value && isNumeric(current.value) ? current.value.v : start;
      const next = value + step;
      if (!inRange(next)) return;
      yield* this.store(counter, int(next), s.nextLine);
    }
  }

  // ---- variables -----------------------------------------------------------

  private declare(name: string, s: Extract<Stmt, { k: 'declare' }>, line: number): void {
    const spec = s.type;
    if (spec.kind === 'base') {
      this.define(name, line, { kind: 'scalar', name, type: spec.base, constant: false });
      return;
    }
    const bounds = spec.bounds.map(({ lower, upper }) => {
      const lo = this.constantInteger(lower, line);
      const hi = this.constantInteger(upper, line);
      if (hi < lo) throw new RuntimeError(`The array bounds [${lo}:${hi}] are the wrong way round`, line);
      return { lower: lo, upper: hi };
    });
    const size = bounds.reduce((n, b) => n * (b.upper - b.lower + 1), 1);
    if (size > this.maxArrayCells) {
      throw new RuntimeError(`${name} would have ${size} elements; the limit is ${this.maxArrayCells}`, line);
    }
    this.define(name, line, { kind: 'array', name, type: spec.base, bounds, cells: new Array<Value | undefined>(size) });
  }

  /** Array bounds: integer literals or constants. */
  private constantInteger(e: Expr, line: number): number {
    let v: Value | undefined;
    if (e.k === 'literal') v = literalValue(e);
    else if (e.k === 'name') {
      const b = this.lookup(e.name);
      if (b?.kind === 'scalar') v = b.value;
    }
    if (!v || v.type !== 'INTEGER') throw new RuntimeError('Array bounds must be whole numbers, e.g. ARRAY[1:10]', line);
    return v.v;
  }

  private define(name: string, line: number, binding: Binding): void {
    const existing = this.frame.vars.get(key(name));
    if (existing) throw new RuntimeError(`${name} has already been declared`, line);
    this.frame.vars.set(key(name), binding);
  }

  private targetType(t: Target): BaseType | undefined {
    return this.lookup(t.name)?.type;
  }

  private *store(t: Target, value: Value, line: number): Exec {
    let b = this.lookup(t.name);
    if (!b) {
      if (!this.implicit || t.k === 'index') {
        throw new RuntimeError(`${t.name} has not been declared. Add DECLARE ${t.name} : <type> before using it.`, line);
      }
      b = { kind: 'scalar', name: t.name, type: value.type, constant: false };
      this.frame.vars.set(key(t.name), b);
    }
    const scope = this.frame.vars.get(key(t.name)) === b ? this.frame.routine : MAIN_PROGRAM;

    if (b.kind === 'scalar') {
      if (t.k === 'index') throw new RuntimeError(`${b.name} is not an array`, line);
      if (b.constant) throw new RuntimeError(`${b.name} is a CONSTANT, so its value can't be changed`, line);
      const v = this.wrap(line, () => convertForStore(value, b.type, b.name));
      b.value = v;
      yield { kind: 'assign', line, name: b.name, value: v, scope };
      return;
    }

    if (t.k !== 'index') throw new RuntimeError(`${b.name} is an array: say which element, e.g. ${b.name}[1]`, line);
    const indices = yield* this.indexValues(b, t.indices, line);
    const v = this.wrap(line, () => convertForStore(value, b.type, `${b.name}[${indices.join(', ')}]`));
    b.cells[offset(b, indices)] = v;
    yield { kind: 'assign', line, name: b.name, indices, value: v, scope };
  }

  private *indexValues(b: ArrayVar, exprs: readonly Expr[], line: number): Exec<number[]> {
    if (exprs.length !== b.bounds.length) {
      const shape = b.bounds.length === 1 ? `${b.name}[index]` : `${b.name}[row, column]`;
      throw new RuntimeError(`${b.name} has ${b.bounds.length} dimension${b.bounds.length > 1 ? 's' : ''}: use ${shape}`, line);
    }
    const out: number[] = [];
    for (const [i, e] of exprs.entries()) {
      const v = yield* this.eval(e);
      if (v.type !== 'INTEGER') throw new RuntimeError(`An array index must be a whole number, not ${describeValue(v)}`, line);
      const { lower, upper } = b.bounds[i] as { lower: number; upper: number };
      if (v.v < lower || v.v > upper) {
        throw new RuntimeError(`Index ${v.v} is outside the bounds of ${b.name} (${lower} to ${upper})`, line);
      }
      out.push(v.v);
    }
    return out;
  }

  // ---- expressions ---------------------------------------------------------

  private *eval(e: Expr): Exec<Value> {
    switch (e.k) {
      case 'literal':
        return literalValue(e);

      case 'name': {
        const b = this.lookup(e.name);
        if (!b) {
          const routine = this.routines.get(key(e.name));
          if (routine?.k === 'function') return (yield* this.callRoutine(routine, [], e.line)) as Value;
          throw new RuntimeError(`${e.name} has not been declared`, e.line);
        }
        if (b.kind === 'array') throw new RuntimeError(`${b.name} is an array: say which element, e.g. ${b.name}[1]`, e.line);
        if (!b.value) throw new RuntimeError(`${b.name} has been declared but has no value yet`, e.line);
        return b.value;
      }

      case 'index': {
        const b = this.lookup(e.name);
        if (!b) throw new RuntimeError(`${e.name} has not been declared`, e.line);
        if (b.kind !== 'array') throw new RuntimeError(`${b.name} is not an array`, e.line);
        const indices = yield* this.indexValues(b, e.indices, e.line);
        const v = b.cells[offset(b, indices)];
        if (!v) throw new RuntimeError(`${b.name}[${indices.join(', ')}] has no value yet`, e.line);
        return v;
      }

      case 'call':
        return yield* this.callExpr(e);

      case 'unary': {
        const v = yield* this.eval(e.operand);
        if (e.op === 'NOT') {
          if (v.type !== 'BOOLEAN') throw new RuntimeError(`NOT needs TRUE or FALSE, not ${describeValue(v)}`, e.line);
          return bool(!v.v);
        }
        if (!isNumeric(v)) throw new RuntimeError(`Can't make ${describeValue(v)} negative`, e.line);
        return { type: v.type, v: -v.v };
      }

      case 'binary': {
        const left = yield* this.eval(e.left);
        // AND / OR stop early once the answer is known.
        if (e.op === 'AND' && left.type === 'BOOLEAN' && !left.v) return bool(false);
        if (e.op === 'OR' && left.type === 'BOOLEAN' && left.v) return bool(true);
        const right = yield* this.eval(e.right);
        return this.wrap(e.line, () => binaryOp(e.op, left, right));
      }
    }
  }

  private *callExpr(e: Extract<Expr, { k: 'call' }>): Exec<Value> {
    const arity = LIBRARY_ROUTINES.get(e.name);
    if (arity !== undefined) {
      if (e.args.length !== arity) {
        throw new RuntimeError(`${e.name} takes ${arity} argument${arity === 1 ? '' : 's'}, but ${e.args.length} were given`, e.line);
      }
      const args: Value[] = [];
      for (const a of e.args) args.push(yield* this.eval(a));
      return this.wrap(e.line, () => this.library(e.name, args));
    }
    const routine = this.routines.get(key(e.name));
    if (!routine) {
      if (LIBRARY_ROUTINES.has(e.name.toUpperCase())) {
        throw new RuntimeError(`Library routines are written in capitals: ${e.name.toUpperCase()}`, e.line);
      }
      throw new RuntimeError(`There is no function called ${e.name}`, e.line);
    }
    if (routine.k === 'procedure') {
      throw new RuntimeError(`${routine.name.name} is a procedure, so it doesn't give back a value. Use CALL ${routine.name.name}(…)`, e.line);
    }
    return (yield* this.callRoutine(routine, e.args, e.line)) as Value;
  }

  private library(name: string, args: Value[]): Value {
    const [a, b, c] = args as [Value, Value, Value];
    const text = (v: Value) => {
      if (!isText(v)) throw new ValueError(`${name} needs a STRING or CHAR, not ${describeValue(v)}`);
      return v.v;
    };
    const whole = (v: Value, what: string) => {
      if (v.type !== 'INTEGER') throw new ValueError(`The ${what} for ${name} must be a whole number, not ${describeValue(v)}`);
      return v.v;
    };
    switch (name) {
      case 'LENGTH':
        return int([...text(a)].length);
      case 'LCASE':
        return { type: a.type === 'CHAR' ? 'CHAR' : 'STRING', v: text(a).toLowerCase() };
      case 'UCASE':
        return { type: a.type === 'CHAR' ? 'CHAR' : 'STRING', v: text(a).toUpperCase() };
      case 'SUBSTRING': {
        const chars = [...text(a)];
        const start = whole(b, 'start position');
        const length = whole(c, 'length');
        if (start < 1 || length < 0 || start + length - 1 > chars.length) {
          throw new ValueError(
            `SUBSTRING asks for ${length} character${length === 1 ? '' : 's'} from position ${start}, but the string has only ${chars.length}`,
          );
        }
        return str(chars.slice(start - 1, start - 1 + length).join(''));
      }
      case 'ROUND': {
        if (!isNumeric(a)) throw new ValueError(`ROUND needs a number, not ${describeValue(a)}`);
        const places = whole(b, 'number of decimal places');
        if (places < 0) throw new ValueError('ROUND needs 0 or more decimal places');
        const rounded = roundHalfAwayFromZero(a.v, places);
        return places === 0 ? int(rounded) : real(rounded);
      }
      case 'RANDOM':
        return real(this.random());
      case 'DIV':
      case 'MOD':
        return binaryOp(name, a, b);
      default:
        throw new ValueError(`Unknown library routine ${name}`);
    }
  }

  private *callRoutine(routine: Routine, args: readonly Expr[], line: number): Exec<Value | undefined> {
    const name = routine.name.name;
    if (args.length !== routine.params.length) {
      throw new RuntimeError(
        `${name} takes ${routine.params.length} parameter${routine.params.length === 1 ? '' : 's'}, but ${args.length} were given`,
        line,
      );
    }
    if (this.frames.length > this.maxCallDepth) {
      throw new RuntimeError(`Too many calls inside calls (more than ${this.maxCallDepth}). Does ${name} call itself forever?`, line);
    }

    // Parameters are passed by value: each argument is evaluated and copied.
    const vars = new Map<string, Binding>();
    for (const [i, p] of routine.params.entries()) {
      const v = yield* this.eval(args[i] as Expr);
      vars.set(key(p.name), {
        kind: 'scalar',
        name: p.name,
        type: p.type,
        constant: false,
        value: this.wrap(line, () => convertForStore(v, p.type, p.name)),
      });
    }

    this.frames.push({ routine: name, vars, callLine: line });
    yield { kind: 'call', line, name };
    let result: Value | undefined;
    try {
      yield* this.block(routine.body);
      if (routine.k === 'function') {
        throw new RuntimeError(`The function ${name} reached ENDFUNCTION without a RETURN`, routine.endLine);
      }
    } catch (e) {
      if (!(e instanceof ReturnSignal)) throw e;
      if (routine.k === 'procedure') throw new RuntimeError('RETURN can only be used inside a FUNCTION', e.line);
      result = this.wrap(e.line, () => convertForStore(e.value, routine.returns, `the result of ${name}`));
    } finally {
      this.frames.pop();
    }
    yield { kind: 'return', line, name, value: result };
    return result;
  }

  // ---- helpers -------------------------------------------------------------

  private *condition(e: Expr, what: string, line: number): Exec<boolean> {
    const v = yield* this.eval(e);
    if (v.type !== 'BOOLEAN') throw new RuntimeError(`The ${what} must be TRUE or FALSE, but it gave ${describeValue(v)}`, line);
    return v.v;
  }

  private *wholeNumber(e: Expr, what: string, line: number): Exec<number> {
    const v = yield* this.eval(e);
    if (v.type !== 'INTEGER') throw new RuntimeError(`The FOR loop ${what} must be a whole number, not ${describeValue(v)}`, line);
    return v.v;
  }

  private *fileName(e: Expr, line: number): Exec<string> {
    const v = yield* this.eval(e);
    if (!isText(v)) throw new RuntimeError(`A file name must be a STRING, such as "Data.txt", not ${describeValue(v)}`, line);
    return v.v;
  }

  /** Run a value or file operation, turning its error into a RuntimeError on `line`. */
  private wrap<T>(line: number, fn: () => T): T {
    try {
      return fn();
    } catch (e) {
      if (e instanceof ValueError || e instanceof FileError) throw new RuntimeError(e.message, line);
      throw e;
    }
  }
}

function literalValue(e: Extract<Expr, { k: 'literal' }>): Value {
  return { type: e.type, v: e.value } as Value;
}

function targetLabel(t: Target): string {
  return t.k === 'index' ? `${t.name}[…]` : t.name;
}

/** Row-major position of an element in an array's cells. */
export function offset(b: ArrayVar, indices: readonly number[]): number {
  let pos = 0;
  for (const [i, idx] of indices.entries()) {
    const { lower, upper } = b.bounds[i] as { lower: number; upper: number };
    pos = pos * (upper - lower + 1) + (idx - lower);
  }
  return pos;
}

function roundHalfAwayFromZero(x: number, places: number): number {
  const sign = x < 0 ? -1 : 1;
  const abs = Math.abs(x);
  // Shifting with exponent notation avoids errors such as 1.005 rounding to 1.00.
  if (String(abs).includes('e')) return (sign * Math.round(abs * 10 ** places)) / 10 ** places;
  const shifted = Math.round(Number(`${abs}e${places}`));
  return sign * Number(`${shifted}e-${places}`);
}
