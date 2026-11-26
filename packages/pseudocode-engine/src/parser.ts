import type { BaseType, BinaryOp, Expr, Literal, Name, Param, Program, Stmt, Target, TypeSpec } from './ast';
import { BASE_TYPES } from './ast';
import { CompileError } from './errors';
import { KEYWORDS, type Token } from './lexer';

/** Messages for block keywords that appear without their opening statement. */
const STRAY: Record<string, string> = {
  THEN: 'THEN without a matching IF',
  ELSE: 'ELSE without a matching IF',
  ENDIF: 'ENDIF without a matching IF',
  OTHERWISE: 'OTHERWISE outside a CASE statement',
  ENDCASE: 'ENDCASE without a matching CASE OF',
  NEXT: 'NEXT without a matching FOR',
  UNTIL: 'UNTIL without a matching REPEAT',
  ENDWHILE: 'ENDWHILE without a matching WHILE',
  ENDPROCEDURE: 'ENDPROCEDURE without a matching PROCEDURE',
  ENDFUNCTION: 'ENDFUNCTION without a matching FUNCTION',
  RETURNS: 'RETURNS is only used in a FUNCTION header',
  TO: 'TO is only used in a FOR loop',
  STEP: 'STEP is only used in a FOR loop',
};

const COMPARISONS = new Set(['=', '<>', '<', '<=', '>', '>=']);

export function parse(tokens: Token[]): Program {
  return new Parser(tokens).program();
}

class Parser {
  private pos = 0;
  /** Nesting depth of blocks, so subroutine definitions can be kept at the top level. */
  private depth = 0;

  constructor(private readonly tokens: Token[]) {}

  program(): Program {
    const body = this.block(() => false);
    const tok = this.peek();
    if (tok.type !== 'eof') this.fail(`Unexpected ${describe(tok)}`, tok);
    return { body };
  }

  // ---- token helpers -------------------------------------------------------

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)] as Token;
  }

  private advance(): Token {
    const tok = this.peek();
    if (tok.type !== 'eof') this.pos++;
    return tok;
  }

  private isKw(word: string, offset = 0): boolean {
    const t = this.peek(offset);
    return t.type === 'keyword' && t.text === word;
  }

  private isOp(op: string, offset = 0): boolean {
    const t = this.peek(offset);
    return t.type === 'op' && t.text === op;
  }

  private skipNewlines(): void {
    while (this.peek().type === 'newline') this.pos++;
  }

  /** The next token that isn't a newline. */
  private peekPastNewlines(): Token {
    let i = 0;
    while (this.peek(i).type === 'newline') i++;
    return this.peek(i);
  }

  private fail(message: string, tok: Token = this.peek()): never {
    throw new CompileError(message, tok.line, tok.col, Math.max(tok.endCol, tok.col + 1));
  }

  private expectKw(word: string, message?: string): Token {
    if (!this.isKw(word)) {
      const tok = this.peek();
      if (tok.type === 'ident' && tok.text.toUpperCase() === word) this.fail(`Keywords are written in capitals: write ${word}`, tok);
      this.fail(message ?? `Expected ${word} but found ${describe(tok)}`, tok);
    }
    return this.advance();
  }

  private expectOp(op: string, message?: string): Token {
    if (!this.isOp(op)) {
      const tok = this.peek();
      if (op === '←' && tok.type === 'op' && tok.text === '=') this.fail('Use ← (or type <-) for assignment, not =', tok);
      this.fail(message ?? `Expected ${op} but found ${describe(tok)}`, tok);
    }
    return this.advance();
  }

  private name(what: string): Name {
    const tok = this.peek();
    if (tok.type === 'ident') {
      this.advance();
      return { name: tok.text, line: tok.line, col: tok.col };
    }
    if (tok.type === 'keyword') this.fail(`${tok.text} is a keyword, so it can't be used as ${what}`, tok);
    return this.fail(`Expected ${what} but found ${describe(tok)}`, tok);
  }

  // ---- statements ----------------------------------------------------------

  private block(isEnd: (tok: Token) => boolean): Stmt[] {
    const body: Stmt[] = [];
    for (;;) {
      this.skipNewlines();
      const tok = this.peek();
      if (tok.type === 'eof' || isEnd(tok)) return body;
      body.push(this.statement());
      this.endOfStatement();
    }
  }

  private endOfStatement(): void {
    const tok = this.peek();
    if (tok.type === 'newline' || tok.type === 'eof' || tok.type === 'keyword') return;
    this.fail(`Unexpected ${describe(tok)}. Start each statement on a new line.`, tok);
  }

  private nested<T>(fn: () => T): T {
    this.depth++;
    try {
      return fn();
    } finally {
      this.depth--;
    }
  }

  private statement(): Stmt {
    const tok = this.peek();
    if (tok.type === 'ident') return this.identStatement();
    if (tok.type !== 'keyword') this.fail(`Unexpected ${describe(tok)}: a statement can't start here`, tok);

    switch (tok.text) {
      case 'DECLARE':
        return this.declare();
      case 'CONSTANT':
        return this.constant();
      case 'INPUT':
        this.advance();
        return { k: 'input', target: this.target(), line: tok.line };
      case 'OUTPUT':
        return this.output();
      case 'IF':
        return this.ifStatement();
      case 'CASE':
        return this.caseStatement();
      case 'FOR':
        return this.forStatement();
      case 'REPEAT':
        return this.repeatStatement();
      case 'WHILE':
        return this.whileStatement();
      case 'PROCEDURE':
      case 'FUNCTION':
        return this.routine();
      case 'CALL':
        return this.call();
      case 'RETURN':
        this.advance();
        return { k: 'return', value: this.expr(), line: tok.line };
      case 'OPENFILE':
        return this.openFile();
      case 'READFILE': {
        this.advance();
        const file = this.expr();
        this.expectOp(',', 'Expected a comma: READFILE "File.txt", Variable');
        return { k: 'readfile', file, target: this.target(), line: tok.line };
      }
      case 'WRITEFILE': {
        this.advance();
        const file = this.expr();
        this.expectOp(',', 'Expected a comma: WRITEFILE "File.txt", Value');
        return { k: 'writefile', file, value: this.expr(), line: tok.line };
      }
      case 'CLOSEFILE':
        this.advance();
        return { k: 'closefile', file: this.expr(), line: tok.line };
      default:
        return this.fail(STRAY[tok.text] ?? `${tok.text} can't start a statement`, tok);
    }
  }

  private identStatement(): Stmt {
    const tok = this.peek();
    const next = this.peek(1);
    if (next.type === 'op' && (next.text === '←' || next.text === '[')) {
      const target = this.target();
      this.expectOp('←');
      return { k: 'assign', target, value: this.expr(), line: tok.line };
    }
    const upper = tok.text.toUpperCase();
    if (KEYWORDS.has(upper)) this.fail(`Keywords are written in capitals: write ${upper}`, tok);
    if (next.type === 'op' && next.text === '=') this.fail('Use ← (or type <-) for assignment, not =', next);
    if (next.type === 'op' && next.text === '(') {
      this.fail(`To run a procedure, write CALL ${tok.text}(…). A function's result must be stored or output.`, tok);
    }
    if (next.type === 'newline' || next.type === 'eof') {
      this.fail(`${tok.text} on its own does nothing. To run a procedure, write CALL ${tok.text}.`, tok);
    }
    return this.fail(`Expected ← after ${tok.text}`, next);
  }

  private target(): Target {
    const n = this.name('a variable name');
    if (this.isOp('[')) return { k: 'index', name: n.name, indices: this.indices(), line: n.line, col: n.col };
    return { k: 'name', ...n };
  }

  private indices(): Expr[] {
    this.expectOp('[');
    const list = [this.expr()];
    while (this.isOp(',')) {
      this.advance();
      list.push(this.expr());
    }
    this.expectOp(']', 'Expected ] to close the array index');
    return list;
  }

  private declare(): Stmt {
    const tok = this.advance();
    const names = [this.name('a variable name')];
    while (this.isOp(',')) {
      this.advance();
      names.push(this.name('a variable name'));
    }
    this.expectOp(':', 'Expected : between the name and its type, e.g. DECLARE Count : INTEGER');
    return { k: 'declare', names, type: this.typeSpec(), line: tok.line };
  }

  private typeSpec(): TypeSpec {
    if (!this.isKw('ARRAY')) return { kind: 'base', base: this.baseType() };
    const arrayTok = this.advance();
    this.expectOp('[', 'Expected [ after ARRAY, e.g. ARRAY[1:10] OF STRING');
    const bounds: { lower: Expr; upper: Expr }[] = [];
    do {
      if (bounds.length > 0) this.advance();
      const lower = this.expr();
      this.expectOp(':', 'Expected : between the lower and upper bound, e.g. [1:10]');
      bounds.push({ lower, upper: this.expr() });
    } while (this.isOp(','));
    if (bounds.length > 2) this.fail('0478 arrays have one or two dimensions', arrayTok);
    this.expectOp(']', 'Expected ] after the array bounds');
    this.expectKw('OF', 'Expected OF and a type, e.g. ARRAY[1:10] OF STRING');
    return { kind: 'array', base: this.baseType(), bounds };
  }

  private baseType(): BaseType {
    const tok = this.peek();
    if (tok.type === 'keyword' && (BASE_TYPES as readonly string[]).includes(tok.text)) {
      this.advance();
      return tok.text as BaseType;
    }
    if (tok.type === 'ident' && (BASE_TYPES as readonly string[]).includes(tok.text.toUpperCase())) {
      this.fail(`Data types are written in capitals: write ${tok.text.toUpperCase()}`, tok);
    }
    if (tok.type === 'ident' && /^(DATE|TIME|FLOAT|INT|STR|BOOL)$/i.test(tok.text)) {
      this.fail(`${tok.text} isn't a 0478 data type. Use INTEGER, REAL, CHAR, STRING or BOOLEAN.`, tok);
    }
    return this.fail(`Expected a data type (INTEGER, REAL, CHAR, STRING or BOOLEAN) but found ${describe(tok)}`, tok);
  }

  private constant(): Stmt {
    const tok = this.advance();
    const name = this.name('a constant name');
    this.expectOp('←', `Expected ← after ${name.name}, e.g. CONSTANT ${name.name} ← 10`);
    const valueTok = this.peek();
    const value = this.expr();
    const literal = asLiteral(value);
    if (!literal) {
      this.fail('A CONSTANT must be given a literal value, such as 10, 6.50 or "Yes", not a calculation', valueTok);
    }
    return { k: 'constant', name, value: literal, line: tok.line };
  }

  private output(): Stmt {
    const tok = this.advance();
    const values = [this.expr()];
    while (this.isOp(',')) {
      this.advance();
      values.push(this.expr());
    }
    return { k: 'output', values, line: tok.line };
  }

  private ifStatement(): Stmt {
    const ifTok = this.advance();
    const cond = this.expr();
    this.skipNewlines();
    this.expectKw('THEN', `Expected THEN after the IF condition`);
    return this.nested(() => {
      const thenBody = this.block((t) => isKw(t, 'ELSE', 'ENDIF'));
      let elseBody: Stmt[] | undefined;
      if (this.isKw('ELSE')) {
        this.advance();
        elseBody = this.block((t) => isKw(t, 'ENDIF'));
      }
      const end = this.expectKw('ENDIF', `Expected ENDIF to close the IF on line ${ifTok.line}`);
      return { k: 'if', cond, then: thenBody, else: elseBody, line: ifTok.line, endLine: end.line } satisfies Stmt;
    });
  }

  private atCaseLabel(): boolean {
    const t = this.peek();
    if (t.type === 'op' && t.text === '-') return ['integer', 'real'].includes(this.peek(1).type);
    return ['integer', 'real', 'string', 'char'].includes(t.type) || isKw(t, 'TRUE', 'FALSE');
  }

  private caseStatement(): Stmt {
    const caseTok = this.advance();
    this.expectKw('OF', 'Expected OF: CASE OF Variable');
    const subject = this.expr();
    return this.nested(() => {
      const branches: { value: Literal; body: Stmt[]; line: number }[] = [];
      let otherwise: { body: Stmt[]; line: number } | undefined;
      for (;;) {
        this.skipNewlines();
        const tok = this.peek();
        if (isKw(tok, 'ENDCASE') || tok.type === 'eof') break;
        if (isKw(tok, 'OTHERWISE')) {
          this.advance();
          if (this.isOp(':')) this.advance();
          otherwise = { body: this.block((t) => isKw(t, 'ENDCASE')), line: tok.line };
          break;
        }
        if (!this.atCaseLabel()) this.fail(`Expected a case value such as 1, 'A' or "Yes", followed by :`, tok);
        const value = asLiteral(this.unary()) as Literal;
        this.expectOp(':', `Expected : after the case value`);
        const body = this.block((t) => isKw(t, 'ENDCASE', 'OTHERWISE') || this.atCaseLabel());
        branches.push({ value, body, line: tok.line });
      }
      const end = this.expectKw('ENDCASE', `Expected ENDCASE to close the CASE on line ${caseTok.line}`);
      return { k: 'case', subject, branches, otherwise, line: caseTok.line, endLine: end.line } satisfies Stmt;
    });
  }

  private forStatement(): Stmt {
    const forTok = this.advance();
    const counter = this.name('a loop counter');
    this.expectOp('←', `Expected ← after the loop counter, e.g. FOR ${counter.name} ← 1 TO 10`);
    const start = this.expr();
    this.expectKw('TO', 'Expected TO, e.g. FOR Count ← 1 TO 10');
    const end = this.expr();
    let step: Expr | undefined;
    if (this.isKw('STEP')) {
      this.advance();
      step = this.expr();
    }
    return this.nested(() => {
      const body = this.block((t) => isKw(t, 'NEXT'));
      const next = this.expectKw('NEXT', `Expected NEXT ${counter.name} to close the FOR on line ${forTok.line}`);
      if (this.peek().type === 'ident') {
        const n = this.advance();
        if (n.text.toLowerCase() !== counter.name.toLowerCase()) {
          this.fail(`NEXT ${n.text} doesn't match the loop counter ${counter.name}`, n);
        }
      }
      return { k: 'for', counter, start, end, step, body, line: forTok.line, nextLine: next.line } satisfies Stmt;
    });
  }

  private repeatStatement(): Stmt {
    const repeatTok = this.advance();
    return this.nested(() => {
      const body = this.block((t) => isKw(t, 'UNTIL'));
      const untilTok = this.expectKw('UNTIL', `Expected UNTIL to close the REPEAT on line ${repeatTok.line}`);
      return { k: 'repeat', body, until: this.expr(), line: repeatTok.line, untilLine: untilTok.line } satisfies Stmt;
    });
  }

  private whileStatement(): Stmt {
    const whileTok = this.advance();
    const cond = this.expr();
    if (isKw(this.peekPastNewlines(), 'DO')) {
      this.skipNewlines();
      this.advance();
    }
    return this.nested(() => {
      const body = this.block((t) => isKw(t, 'ENDWHILE'));
      const end = this.expectKw('ENDWHILE', `Expected ENDWHILE to close the WHILE on line ${whileTok.line}`);
      return { k: 'while', cond, body, line: whileTok.line, endLine: end.line } satisfies Stmt;
    });
  }

  private routine(): Stmt {
    const tok = this.advance();
    const isFunction = tok.text === 'FUNCTION';
    if (this.depth > 0) {
      this.fail('Procedures and functions must be defined at the start of the program, not inside other statements', tok);
    }
    const name = this.name(isFunction ? 'a function name' : 'a procedure name');
    const params: Param[] = [];
    if (this.isOp('(')) {
      this.advance();
      if (!this.isOp(')')) {
        do {
          if (params.length > 0) this.advance();
          const p = this.name('a parameter name');
          this.expectOp(':', `Expected : and a type after ${p.name}, e.g. ${p.name} : INTEGER`);
          params.push({ ...p, type: this.baseType() });
        } while (this.isOp(','));
      }
      this.expectOp(')', 'Expected ) to close the parameter list');
    }
    let returns: BaseType | undefined;
    if (isFunction) {
      if (isKw(this.peekPastNewlines(), 'RETURNS')) this.skipNewlines();
      this.expectKw('RETURNS', `Expected RETURNS and a type, e.g. FUNCTION ${name.name}(…) RETURNS INTEGER`);
      returns = this.baseType();
    }
    const endWord = isFunction ? 'ENDFUNCTION' : 'ENDPROCEDURE';
    return this.nested(() => {
      const body = this.block((t) => isKw(t, endWord));
      const end = this.expectKw(endWord, `Expected ${endWord} to close the ${tok.text} on line ${tok.line}`);
      return isFunction
        ? { k: 'function', name, params, returns: returns as BaseType, body, line: tok.line, endLine: end.line }
        : { k: 'procedure', name, params, body, line: tok.line, endLine: end.line };
    });
  }

  private call(): Stmt {
    const tok = this.advance();
    const name = this.name('a procedure name');
    return { k: 'call', name, args: this.isOp('(') ? this.args() : [], line: tok.line };
  }

  private args(): Expr[] {
    this.expectOp('(');
    const args: Expr[] = [];
    if (!this.isOp(')')) {
      do {
        if (args.length > 0) this.advance();
        args.push(this.expr());
      } while (this.isOp(','));
    }
    this.expectOp(')', 'Expected ) to close the argument list');
    return args;
  }

  private openFile(): Stmt {
    const tok = this.advance();
    const file = this.expr();
    this.expectKw('FOR', 'Expected FOR READ or FOR WRITE after the file name');
    const mode = this.peek();
    if (!isKw(mode, 'READ', 'WRITE')) this.fail('Files are opened FOR READ or FOR WRITE', mode);
    this.advance();
    return { k: 'openfile', file, mode: mode.text as 'READ' | 'WRITE', line: tok.line };
  }

  // ---- expressions ---------------------------------------------------------
  // Lowest to highest: OR, AND, NOT, comparison, + -, * / DIV MOD, unary -, ^

  private expr(): Expr {
    return this.or();
  }

  private binaryLevel(ops: readonly string[], next: () => Expr): Expr {
    let left = next();
    for (;;) {
      const tok = this.peek();
      const isOp = (tok.type === 'op' || tok.type === 'keyword') && ops.includes(tok.text);
      if (!isOp) return left;
      this.advance();
      const right = next();
      left = { k: 'binary', op: tok.text as BinaryOp, left, right, line: tok.line, col: tok.col };
    }
  }

  private or(): Expr {
    return this.binaryLevel(['OR'], () => this.and());
  }

  private and(): Expr {
    return this.binaryLevel(['AND'], () => this.not());
  }

  private not(): Expr {
    if (this.isKw('NOT')) {
      const tok = this.advance();
      return { k: 'unary', op: 'NOT', operand: this.not(), line: tok.line, col: tok.col };
    }
    return this.comparison();
  }

  private comparison(): Expr {
    const left = this.additive();
    const tok = this.peek();
    if (tok.type !== 'op' || !COMPARISONS.has(tok.text)) return left;
    this.advance();
    const right = this.additive();
    const after = this.peek();
    if (after.type === 'op' && COMPARISONS.has(after.text)) {
      this.fail('Compare two values at a time, e.g. A < B AND B < C', after);
    }
    return { k: 'binary', op: tok.text as BinaryOp, left, right, line: tok.line, col: tok.col };
  }

  private additive(): Expr {
    return this.binaryLevel(['+', '-'], () => this.multiplicative());
  }

  private multiplicative(): Expr {
    return this.binaryLevel(['*', '/', 'DIV', 'MOD'], () => this.unary());
  }

  private unary(): Expr {
    if (this.isOp('-')) {
      const tok = this.advance();
      const operand = this.unary();
      if (operand.k === 'literal' && typeof operand.value === 'number') {
        return { ...operand, value: -operand.value, line: tok.line, col: tok.col };
      }
      return { k: 'unary', op: '-', operand, line: tok.line, col: tok.col };
    }
    if (this.isOp('+')) this.advance();
    return this.power();
  }

  private power(): Expr {
    const base = this.primary();
    if (!this.isOp('^')) return base;
    const tok = this.advance();
    return { k: 'binary', op: '^', left: base, right: this.unary(), line: tok.line, col: tok.col };
  }

  private primary(): Expr {
    const tok = this.peek();
    const pos = { line: tok.line, col: tok.col };
    switch (tok.type) {
      case 'integer':
        this.advance();
        return { k: 'literal', type: 'INTEGER', value: Number(tok.text), ...pos };
      case 'real':
        this.advance();
        return { k: 'literal', type: 'REAL', value: Number(tok.text), ...pos };
      case 'string':
        this.advance();
        return { k: 'literal', type: 'STRING', value: tok.text, ...pos };
      case 'char':
        this.advance();
        return { k: 'literal', type: 'CHAR', value: tok.text, ...pos };
      case 'ident': {
        this.advance();
        if (this.isOp('[')) return { k: 'index', name: tok.text, indices: this.indices(), ...pos };
        if (this.isOp('(')) return { k: 'call', name: tok.text, args: this.args(), ...pos };
        const upper = tok.text.toUpperCase();
        if (upper === 'TRUE' || upper === 'FALSE') this.fail(`Write ${upper} in capitals`, tok);
        return { k: 'name', name: tok.text, ...pos };
      }
      case 'keyword':
        if (tok.text === 'TRUE' || tok.text === 'FALSE') {
          this.advance();
          return { k: 'literal', type: 'BOOLEAN', value: tok.text === 'TRUE', ...pos };
        }
        if ((tok.text === 'DIV' || tok.text === 'MOD') && this.isOp('(', 1)) {
          this.advance();
          return { k: 'call', name: tok.text, args: this.args(), ...pos };
        }
        break;
      case 'op':
        if (tok.text === '(') {
          this.advance();
          const inner = this.expr();
          this.expectOp(')', 'Expected ) to close the bracket');
          return inner;
        }
        break;
    }
    return this.fail(`Expected a value but found ${describe(tok)}`, tok);
  }
}

function isKw(tok: Token, ...words: string[]): boolean {
  return tok.type === 'keyword' && words.includes(tok.text);
}

function asLiteral(e: Expr): Literal | undefined {
  return e.k === 'literal' ? e : undefined;
}

function describe(tok: Token): string {
  switch (tok.type) {
    case 'newline':
      return 'the end of the line';
    case 'eof':
      return 'the end of the program';
    case 'string':
      return `"${tok.text}"`;
    case 'char':
      return `'${tok.text}'`;
    default:
      return `"${tok.text}"`;
  }
}
