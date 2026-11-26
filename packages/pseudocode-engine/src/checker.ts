import type { Expr, Program, Routine, Stmt, Target } from './ast';
import type { Diagnostic, Severity } from './errors';
import { KEYWORDS, LIBRARY_ROUTINES } from './lexer';

export interface CheckOptions {
  /** Using a variable that was never declared: an error (default) or just a warning. */
  undeclared?: Severity;
}

interface Sym {
  name: string;
  kind: 'variable' | 'array' | 'constant';
  dims: number;
  line: number;
}

type Scope = Map<string, Sym>;

const MAX_PARAMS = 3;
const MAX_NESTING = 3;

/**
 * Static checks run before a program is allowed to start: real errors
 * (undeclared names, wrong argument counts, assigning to a CONSTANT, ...)
 * plus warnings for habits that lose marks in the exam.
 */
export function check(program: Program, options: CheckOptions = {}): Diagnostic[] {
  return new Checker(options).run(program);
}

class Checker {
  private readonly diagnostics: Diagnostic[] = [];
  private readonly routines = new Map<string, Routine>();
  private readonly spellings = new Map<string, string>();
  private readonly warnedSpellings = new Set<string>();
  private readonly undeclared: Severity;
  private globals: Scope = new Map();
  private locals: Scope | null = null;
  private routine: Routine | null = null;
  private sawReturn = false;
  private nesting = 0;

  constructor(options: CheckOptions) {
    this.undeclared = options.undeclared ?? 'error';
  }

  run(program: Program): Diagnostic[] {
    this.collectRoutines(program.body);
    this.globals = this.collectDeclarations(program.body.filter((s) => s.k !== 'procedure' && s.k !== 'function'));

    for (const s of program.body) {
      if (s.k === 'procedure' || s.k === 'function') this.checkRoutine(s);
      else this.stmt(s);
    }
    return this.diagnostics.sort((a, b) => a.line - b.line || (a.col ?? 0) - (b.col ?? 0));
  }

  private add(severity: Severity, message: string, line: number, col?: number, length?: number): void {
    this.diagnostics.push({
      severity,
      message,
      line,
      col,
      endCol: col !== undefined && length !== undefined ? col + length : undefined,
      source: 'check',
    });
  }

  // ---- declarations --------------------------------------------------------

  private collectRoutines(body: readonly Stmt[]): void {
    let sawMainProgram = false;
    let warnedOrder = false;
    for (const s of body) {
      if (s.k !== 'procedure' && s.k !== 'function') {
        sawMainProgram = true;
        continue;
      }
      const kind = s.k === 'function' ? 'function' : 'procedure';
      const existing = this.routines.get(key(s.name.name));
      if (existing) {
        this.add('error', `${s.name.name} is already defined on line ${existing.line}`, s.line, s.name.col, s.name.name.length);
      } else {
        this.routines.set(key(s.name.name), s);
      }
      this.identifier(s.name.name, s.name.line, s.name.col, kind);
      if (sawMainProgram && !warnedOrder) {
        warnedOrder = true;
        this.add('warning', 'Define procedures and functions at the start of the program, before the main program', s.line);
      }
      if (s.params.length > MAX_PARAMS) {
        this.add('warning', `${s.name.name} has ${s.params.length} parameters; 0478 subroutines have at most ${MAX_PARAMS}`, s.line);
      }
    }
  }

  /** Declarations in a block (including nested blocks), so use-before-order doesn't matter. */
  private collectDeclarations(body: readonly Stmt[], params: Routine['params'] = []): Scope {
    const scope: Scope = new Map();
    const add = (name: string, line: number, col: number, sym: Omit<Sym, 'name' | 'line'>) => {
      const existing = scope.get(key(name));
      if (existing) {
        this.add('error', `${name} is already declared on line ${existing.line}`, line, col, name.length);
        return;
      }
      if (this.routines.has(key(name))) {
        this.add('error', `${name} is already the name of a procedure or function`, line, col, name.length);
      }
      this.identifier(name, line, col, sym.kind === 'constant' ? 'constant' : 'variable');
      scope.set(key(name), { name, line, ...sym });
    };

    for (const p of params) add(p.name, p.line, p.col, { kind: 'variable', dims: 0 });
    walkStatements(body, (s) => {
      if (s.k === 'declare') {
        for (const n of s.names) {
          add(n.name, n.line, n.col, s.type.kind === 'array'
            ? { kind: 'array', dims: s.type.bounds.length }
            : { kind: 'variable', dims: 0 });
        }
      } else if (s.k === 'constant') {
        add(s.name.name, s.name.line, s.name.col, { kind: 'constant', dims: 0 });
      }
    });
    return scope;
  }

  private identifier(name: string, line: number, col: number, what: string): void {
    const fix = name
      .split('_')
      .filter(Boolean)
      .map((part) => (part[0] ?? '').toUpperCase() + part.slice(1))
      .join('');
    if (name.includes('_')) {
      this.add('warning', `Identifiers use letters and digits only, no underscores: try ${fix}`, line, col, name.length);
    } else if (/^[a-z]/.test(name)) {
      this.add('warning', `Identifiers start with a capital letter: ${fix}`, line, col, name.length);
    }
    const upper = name.toUpperCase();
    if (KEYWORDS.has(upper) || LIBRARY_ROUTINES.has(upper)) {
      this.add('warning', `${name} is the same as the keyword ${upper}; choose a different ${what} name`, line, col, name.length);
    }
    this.spelling(name, line, col);
  }

  /** Identifiers aren't case-sensitive, so Total and TOTAL are the same name. Flag mixed spellings. */
  private spelling(name: string, line: number, col: number): void {
    const first = this.spellings.get(key(name));
    if (first === undefined) {
      this.spellings.set(key(name), name);
    } else if (first !== name && !this.warnedSpellings.has(name)) {
      this.warnedSpellings.add(name);
      this.add(
        'warning',
        `${name} and ${first} are the same identifier (identifiers are not case-sensitive). Use one spelling.`,
        line,
        col,
        name.length,
      );
    }
  }

  // ---- statements ----------------------------------------------------------

  private checkRoutine(r: Routine): void {
    this.locals = this.collectDeclarations(r.body, r.params);
    this.routine = r;
    this.sawReturn = false;
    this.nesting = 0;
    this.block(r.body);
    if (r.k === 'function' && !this.sawReturn) {
      this.add('error', `The function ${r.name.name} never RETURNs a value`, r.line, r.name.col, r.name.name.length);
    }
    this.locals = null;
    this.routine = null;
  }

  private block(body: readonly Stmt[]): void {
    for (const s of body) this.stmt(s);
  }

  private nested(line: number, fn: () => void): void {
    this.nesting++;
    if (this.nesting === MAX_NESTING + 1) {
      this.add('warning', `More than ${MAX_NESTING} levels of nesting. Exam answers should keep to ${MAX_NESTING} or fewer.`, line);
    }
    fn();
    this.nesting--;
  }

  private stmt(s: Stmt): void {
    switch (s.k) {
      case 'declare':
        for (const b of s.type.kind === 'array' ? s.type.bounds : []) {
          this.expr(b.lower);
          this.expr(b.upper);
        }
        return;
      case 'constant':
        return;
      case 'assign':
        this.expr(s.value);
        this.target(s.target, 'assign to');
        return;
      case 'input':
        this.target(s.target, 'INPUT into');
        return;
      case 'output':
        s.values.forEach((v) => this.expr(v));
        return;
      case 'if':
        this.expr(s.cond);
        this.nested(s.line, () => {
          this.block(s.then);
          if (s.else) this.block(s.else);
        });
        return;
      case 'case':
        this.expr(s.subject);
        this.nested(s.line, () => {
          const seen = new Map<string, number>();
          for (const b of s.branches) {
            const k = `${b.value.type}:${String(b.value.value)}`;
            if (seen.has(k)) {
              this.add('warning', `This case value was already used on line ${seen.get(k)}, so this branch can never run`, b.line);
            } else {
              seen.set(k, b.line);
            }
            this.block(b.body);
          }
          if (s.otherwise) this.block(s.otherwise.body);
        });
        return;
      case 'for':
        this.target({ k: 'name', ...s.counter }, 'use as a loop counter');
        this.expr(s.start);
        this.expr(s.end);
        if (s.step) this.expr(s.step);
        this.nested(s.line, () => this.block(s.body));
        return;
      case 'repeat':
        this.nested(s.line, () => this.block(s.body));
        this.expr(s.until);
        return;
      case 'while':
        this.expr(s.cond);
        this.nested(s.line, () => this.block(s.body));
        return;
      case 'call': {
        s.args.forEach((a) => this.expr(a));
        const r = this.routines.get(key(s.name.name));
        if (!r) {
          const library = LIBRARY_ROUTINES.has(s.name.name.toUpperCase());
          this.add(
            'error',
            library ? `${s.name.name} is a library function: use its result, e.g. X ← ${s.name.name}(…)` : `There is no procedure called ${s.name.name}`,
            s.line,
            s.name.col,
            s.name.name.length,
          );
          return;
        }
        this.spelling(s.name.name, s.name.line, s.name.col);
        if (r.k === 'function') {
          this.add(
            'warning',
            `CALL is used with procedures. ${r.name.name} is a function, so use its result, e.g. Result ← ${r.name.name}(…)`,
            s.line,
            s.name.col,
            s.name.name.length,
          );
        }
        this.argCount(r, s.args.length, s.line, s.name.col);
        return;
      }
      case 'return':
        this.expr(s.value);
        if (this.routine?.k !== 'function') this.add('error', 'RETURN can only be used inside a FUNCTION', s.line);
        else this.sawReturn = true;
        return;
      case 'openfile':
      case 'closefile':
        this.expr(s.file);
        return;
      case 'readfile':
        this.expr(s.file);
        this.target(s.target, 'READFILE into');
        return;
      case 'writefile':
        this.expr(s.file);
        this.expr(s.value);
        return;
      case 'procedure':
      case 'function':
        return; // checked separately
    }
  }

  // ---- names and expressions -----------------------------------------------

  private resolve(name: string, line: number, col: number): Sym | undefined {
    const sym = this.locals?.get(key(name)) ?? this.globals.get(key(name));
    this.spelling(name, line, col);
    return sym;
  }

  private target(t: Target, action: string): void {
    const sym = this.resolve(t.name, t.line, t.col);
    if (!sym) {
      this.add(this.undeclared, `${t.name} has not been declared. Add DECLARE ${t.name} : <type>.`, t.line, t.col, t.name.length);
    } else if (sym.kind === 'constant') {
      this.add('error', `${sym.name} is a CONSTANT, so you can't ${action} it`, t.line, t.col, t.name.length);
    } else if (sym.kind === 'array' && t.k === 'name') {
      this.add('error', `${sym.name} is an array: say which element, e.g. ${sym.name}[1]`, t.line, t.col, t.name.length);
    }
    if (t.k === 'index') this.indices(sym, t.name, t.indices, t.line, t.col);
  }

  private indices(sym: Sym | undefined, name: string, indices: readonly Expr[], line: number, col: number): void {
    indices.forEach((i) => this.expr(i));
    if (!sym) return;
    if (sym.kind !== 'array') {
      this.add('error', `${sym.name} is not an array`, line, col, name.length);
    } else if (sym.dims !== indices.length) {
      const shape = sym.dims === 1 ? `${sym.name}[index]` : `${sym.name}[row, column]`;
      this.add('error', `${sym.name} has ${sym.dims} dimension${sym.dims > 1 ? 's' : ''}: use ${shape}`, line, col, name.length);
    }
  }

  private expr(e: Expr): void {
    switch (e.k) {
      case 'literal':
        return;
      case 'name': {
        const sym = this.resolve(e.name, e.line, e.col);
        if (sym) {
          if (sym.kind === 'array') {
            this.add('error', `${sym.name} is an array: say which element, e.g. ${sym.name}[1]`, e.line, e.col, e.name.length);
          }
          return;
        }
        const r = this.routines.get(key(e.name));
        if (r?.k === 'function' && r.params.length === 0) return;
        if (r) {
          this.add('error', `${r.name.name} is a ${r.k}; it can't be used as a value here`, e.line, e.col, e.name.length);
          return;
        }
        this.add(this.undeclared, `${e.name} has not been declared`, e.line, e.col, e.name.length);
        return;
      }
      case 'index':
        this.indices(this.resolve(e.name, e.line, e.col), e.name, e.indices, e.line, e.col);
        return;
      case 'call': {
        e.args.forEach((a) => this.expr(a));
        const arity = LIBRARY_ROUTINES.get(e.name);
        if (arity !== undefined) {
          if (arity !== e.args.length) {
            this.add('error', `${e.name} takes ${arity} argument${arity === 1 ? '' : 's'}, but ${e.args.length} were given`, e.line, e.col, e.name.length);
          }
          return;
        }
        const r = this.routines.get(key(e.name));
        if (!r) {
          const upper = e.name.toUpperCase();
          const message = LIBRARY_ROUTINES.has(upper)
            ? `Library routines are written in capitals: ${upper}`
            : this.locals?.has(key(e.name)) || this.globals.has(key(e.name))
              ? `${e.name} is a variable, not a function. For an array element, use square brackets: ${e.name}[…]`
              : `There is no function called ${e.name}`;
          this.add('error', message, e.line, e.col, e.name.length);
          return;
        }
        this.spelling(e.name, e.line, e.col);
        if (r.k === 'procedure') {
          this.add('error', `${r.name.name} is a procedure, so it doesn't give back a value. Use CALL ${r.name.name}(…)`, e.line, e.col, e.name.length);
        }
        this.argCount(r, e.args.length, e.line, e.col);
        return;
      }
      case 'unary':
        this.expr(e.operand);
        return;
      case 'binary':
        this.expr(e.left);
        this.expr(e.right);
        return;
    }
  }

  private argCount(r: Routine, given: number, line: number, col: number): void {
    if (r.params.length !== given) {
      this.add(
        'error',
        `${r.name.name} takes ${r.params.length} parameter${r.params.length === 1 ? '' : 's'}, but ${given} were given`,
        line,
        col,
        r.name.name.length,
      );
    }
  }
}

function key(name: string): string {
  return name.toLowerCase();
}

/** Visit statements in a block and all nested blocks (not into subroutine definitions). */
export function walkStatements(body: readonly Stmt[], visit: (s: Stmt) => void): void {
  for (const s of body) {
    visit(s);
    switch (s.k) {
      case 'if':
        walkStatements(s.then, visit);
        if (s.else) walkStatements(s.else, visit);
        break;
      case 'case':
        s.branches.forEach((b) => walkStatements(b.body, visit));
        if (s.otherwise) walkStatements(s.otherwise.body, visit);
        break;
      case 'for':
      case 'repeat':
      case 'while':
        walkStatements(s.body, visit);
        break;
    }
  }
}
