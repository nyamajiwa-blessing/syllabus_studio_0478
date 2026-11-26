import { CompileError } from './errors';

/** Keywords from syllabus section 4. They must be written in capitals. */
export const KEYWORDS: ReadonlySet<string> = new Set([
  'DECLARE', 'CONSTANT', 'ARRAY', 'OF',
  'INTEGER', 'REAL', 'CHAR', 'STRING', 'BOOLEAN', 'TRUE', 'FALSE',
  'INPUT', 'OUTPUT',
  'IF', 'THEN', 'ELSE', 'ENDIF',
  'CASE', 'OTHERWISE', 'ENDCASE',
  'FOR', 'TO', 'STEP', 'NEXT',
  'REPEAT', 'UNTIL', 'WHILE', 'DO', 'ENDWHILE',
  'PROCEDURE', 'ENDPROCEDURE', 'CALL', 'FUNCTION', 'RETURNS', 'RETURN', 'ENDFUNCTION',
  'AND', 'OR', 'NOT', 'DIV', 'MOD',
  'OPENFILE', 'READFILE', 'WRITEFILE', 'CLOSEFILE', 'READ', 'WRITE',
]);

/** Library routines, called like functions. */
export const LIBRARY_ROUTINES: ReadonlyMap<string, number> = new Map([
  ['LENGTH', 1],
  ['LCASE', 1],
  ['UCASE', 1],
  ['SUBSTRING', 3],
  ['ROUND', 2],
  ['RANDOM', 0],
  ['DIV', 2],
  ['MOD', 2],
]);

export type TokenType = 'integer' | 'real' | 'string' | 'char' | 'ident' | 'keyword' | 'op' | 'newline' | 'eof';

export interface Token {
  type: TokenType;
  /** Source text (for strings and chars: the contents, without quotes). */
  text: string;
  line: number;
  col: number;
  /** Column just after the token, for error highlighting. */
  endCol: number;
}

/**
 * Tidy text pasted from Word or a PDF: curly quotes become straight quotes,
 * Windows line endings become \n, and non-breaking spaces become spaces.
 */
export function normaliseSource(source: string): string {
  return source
    .replace(/\r\n?/g, '\n')
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/\u00A0/g, ' ');
}

const SINGLE_OPS = new Set(['=', '<', '>', '+', '-', '*', '/', '^', '(', ')', '[', ']', ',', ':']);

export function lex(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let lineStart = 0;

  const col = (at: number) => at - lineStart + 1;
  const push = (type: TokenType, text: string, start: number, end: number) =>
    tokens.push({ type, text, line, col: col(start), endCol: col(end) });
  const fail = (message: string, start: number, end = start + 1): never => {
    throw new CompileError(message, line, col(start), col(end));
  };

  while (i < source.length) {
    const c = source[i] as string;

    if (c === '\n') {
      push('newline', '\n', i, i + 1);
      i++;
      line++;
      lineStart = i;
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      i++;
      continue;
    }
    if (c === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    }

    if (isDigit(c)) {
      const start = i;
      while (isDigit(source[i])) i++;
      if (source[i] === '.') {
        if (!isDigit(source[i + 1])) {
          fail(`A real number needs a digit after the point: write ${source.slice(start, i)}.0`, start, i + 1);
        }
        i++;
        while (isDigit(source[i])) i++;
        push('real', source.slice(start, i), start, i);
      } else {
        push('integer', source.slice(start, i), start, i);
      }
      continue;
    }
    if (c === '.' && isDigit(source[i + 1])) {
      let end = i + 1;
      while (isDigit(source[end])) end++;
      fail(`A real number needs a digit before the point: write 0${source.slice(i, end)}`, i, end);
    }

    if (isLetter(c) || c === '_') {
      const start = i;
      while (i < source.length && (isLetter(source[i]) || isDigit(source[i]) || source[i] === '_')) i++;
      const word = source.slice(start, i);
      push(KEYWORDS.has(word) ? 'keyword' : 'ident', word, start, i);
      continue;
    }

    if (c === '"') {
      const start = i;
      i++;
      while (i < source.length && source[i] !== '"' && source[i] !== '\n') i++;
      if (source[i] !== '"') fail('This string has no closing double quote (")', start, i);
      push('string', source.slice(start + 1, i), start, i + 1);
      i++;
      continue;
    }

    if (c === "'") {
      const start = i;
      i++;
      while (i < source.length && source[i] !== "'" && source[i] !== '\n') i++;
      if (source[i] !== "'") fail("This character has no closing single quote (')", start, i);
      const text = source.slice(start + 1, i);
      if ([...text].length !== 1) {
        fail(
          text.length === 0
            ? 'A CHAR holds exactly one character'
            : `A CHAR holds exactly one character. For text, use double quotes: "${text}"`,
          start,
          i + 1,
        );
      }
      push('char', text, start, i + 1);
      i++;
      continue;
    }

    // Operators
    const two = source.slice(i, i + 2);
    if (c === '←' || two === '<-') {
      const len = c === '←' ? 1 : 2;
      push('op', '←', i, i + len);
      i += len;
      continue;
    }
    if (two === '<=' || two === '>=' || two === '<>') {
      push('op', two, i, i + 2);
      i += 2;
      continue;
    }
    const mapped = { '≤': '<=', '≥': '>=', '≠': '<>' }[c];
    if (mapped) {
      push('op', mapped, i, i + 1);
      i++;
      continue;
    }
    if (SINGLE_OPS.has(c)) {
      push('op', c, i, i + 1);
      i++;
      continue;
    }
    if (c === '&') {
      fail('& is not part of 0478 pseudocode. To output several values, separate them with commas: OUTPUT "Total: ", Total', i);
    }
    fail(`Unexpected character "${c}"`, i);
  }

  tokens.push({ type: 'eof', text: '', line, col: col(i), endCol: col(i) });
  return tokens;
}

function isDigit(c: string | undefined): boolean {
  return c !== undefined && c >= '0' && c <= '9';
}

function isLetter(c: string | undefined): boolean {
  return c !== undefined && ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z'));
}
