export type BaseType = 'INTEGER' | 'REAL' | 'CHAR' | 'STRING' | 'BOOLEAN';

export const BASE_TYPES: readonly BaseType[] = ['INTEGER', 'REAL', 'CHAR', 'STRING', 'BOOLEAN'];

export interface Pos {
  line: number;
  col: number;
}

export interface Name extends Pos {
  name: string;
}

export type TypeSpec =
  | { kind: 'base'; base: BaseType }
  | { kind: 'array'; base: BaseType; bounds: { lower: Expr; upper: Expr }[] };

export type BinaryOp = '+' | '-' | '*' | '/' | '^' | 'DIV' | 'MOD' | '=' | '<>' | '<' | '<=' | '>' | '>=' | 'AND' | 'OR';

export type Expr =
  | ({ k: 'literal'; type: BaseType; value: number | string | boolean } & Pos)
  | ({ k: 'name'; name: string } & Pos)
  | ({ k: 'index'; name: string; indices: Expr[] } & Pos)
  | ({ k: 'call'; name: string; args: Expr[] } & Pos)
  | ({ k: 'unary'; op: '-' | 'NOT'; operand: Expr } & Pos)
  | ({ k: 'binary'; op: BinaryOp; left: Expr; right: Expr } & Pos);

export type Literal = Extract<Expr, { k: 'literal' }>;

/** Something a value can be stored in. */
export type Target = ({ k: 'name'; name: string } & Pos) | ({ k: 'index'; name: string; indices: Expr[] } & Pos);

export interface Param extends Name {
  type: BaseType;
}

export type Stmt =
  | { k: 'declare'; names: Name[]; type: TypeSpec; line: number }
  | { k: 'constant'; name: Name; value: Literal; line: number }
  | { k: 'assign'; target: Target; value: Expr; line: number }
  | { k: 'input'; target: Target; line: number }
  | { k: 'output'; values: Expr[]; line: number }
  | { k: 'if'; cond: Expr; then: Stmt[]; else?: Stmt[]; line: number; endLine: number }
  | {
      k: 'case';
      subject: Expr;
      branches: { value: Literal; body: Stmt[]; line: number }[];
      otherwise?: { body: Stmt[]; line: number };
      line: number;
      endLine: number;
    }
  | { k: 'for'; counter: Name; start: Expr; end: Expr; step?: Expr; body: Stmt[]; line: number; nextLine: number }
  | { k: 'repeat'; body: Stmt[]; until: Expr; line: number; untilLine: number }
  | { k: 'while'; cond: Expr; body: Stmt[]; line: number; endLine: number }
  | { k: 'call'; name: Name; args: Expr[]; line: number }
  | { k: 'return'; value: Expr; line: number }
  | { k: 'openfile'; file: Expr; mode: 'READ' | 'WRITE'; line: number }
  | { k: 'readfile'; file: Expr; target: Target; line: number }
  | { k: 'writefile'; file: Expr; value: Expr; line: number }
  | { k: 'closefile'; file: Expr; line: number }
  | { k: 'procedure'; name: Name; params: Param[]; body: Stmt[]; line: number; endLine: number }
  | { k: 'function'; name: Name; params: Param[]; returns: BaseType; body: Stmt[]; line: number; endLine: number };

export type Routine = Extract<Stmt, { k: 'procedure' | 'function' }>;

export interface Program {
  body: Stmt[];
}
