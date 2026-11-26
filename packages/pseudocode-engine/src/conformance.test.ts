import { describe, expect, it } from 'vitest';
import { compile, runProgram } from './index';

/** Run a program and return its output, failing the test on any error. */
function out(source: string, inputs: string[] = []): string[] {
  const result = runProgram(source, inputs);
  if (result.error) throw new Error(`Line ${result.error.line}: ${result.error.message}`);
  return result.output;
}

/** Run a program that should fail, returning the error. */
function err(source: string, inputs: string[] = []) {
  const result = runProgram(source, inputs);
  expect(result.status).toBe('error');
  return result.error ?? { message: '', line: 0 };
}

describe('literals and types', () => {
  it('requires a digit on both sides of the point', () => {
    expect(err('DECLARE X : REAL\nX ← 4.').message).toMatch(/write 4\.0/);
    expect(err('DECLARE X : REAL\nX ← .5').message).toMatch(/write 0\.5/);
  });

  it('distinguishes CHAR and STRING quotes', () => {
    expect(err("DECLARE C : CHAR\nC ← 'ab'").message).toMatch(/exactly one character/);
    expect(err('DECLARE C : CHAR\nC ← "a"').message).toMatch(/single quotes/);
    expect(out("DECLARE S : STRING\nS ← 'a'\nOUTPUT S")).toEqual(['a']);
  });

  it('converts curly quotes pasted from Word', () => {
    expect(out('OUTPUT “Hello”')).toEqual(['Hello']);
  });

  it('accepts <- as well as ← for assignment', () => {
    expect(out('DECLARE X : INTEGER\nX <- 3\nOUTPUT X')).toEqual(['3']);
  });

  it('/ always gives REAL, so storing it in an INTEGER is an error', () => {
    expect(out('OUTPUT 7 / 2')).toEqual(['3.5']);
    expect(err('DECLARE X : INTEGER\nX ← 6 / 2').message).toMatch(/Use DIV/);
  });

  it('widens INTEGER to REAL', () => {
    expect(out('DECLARE X : REAL\nX ← 3\nOUTPUT X + 0.5')).toEqual(['3.5']);
  });

  it('hides floating-point noise in output', () => {
    expect(out('OUTPUT 0.1 + 0.2')).toEqual(['0.3']);
  });

  it('outputs booleans as TRUE and FALSE', () => {
    expect(out('OUTPUT 3 > 2, " ", NOT TRUE')).toEqual(['TRUE FALSE']);
  });
});

describe('operators', () => {
  it('supports DIV and MOD in both infix and function form', () => {
    expect(out('OUTPUT 17 DIV 5, " ", 17 MOD 5, " ", DIV(17, 5), " ", MOD(17, 5)')).toEqual(['3 2 3 2']);
  });

  it('applies precedence: ^ before * before +, unary minus below ^', () => {
    expect(out('OUTPUT 2 + 3 * 4, " ", 2 ^ 3 ^ 2, " ", -2 ^ 2, " ", (2 + 3) * 4')).toEqual(['14 512 -4 20']);
  });

  it('applies NOT before AND before OR', () => {
    expect(out('OUTPUT TRUE OR FALSE AND FALSE, " ", NOT FALSE AND FALSE')).toEqual(['TRUE FALSE']);
  });

  it('reports division by zero', () => {
    expect(err('OUTPUT 1 / 0').message).toMatch(/Division by zero/);
    expect(err('OUTPUT 5 MOD 0').message).toMatch(/MOD by zero/);
  });

  it('rejects joining strings with + or &', () => {
    expect(err('OUTPUT "a" + "b"').message).toMatch(/separate them with commas/);
    expect(err('OUTPUT "a" & "b"').message).toMatch(/commas/);
  });

  it('rejects comparing different types', () => {
    expect(err('OUTPUT 5 = "5"').message).toMatch(/Can't compare/);
  });
});

describe('selection', () => {
  it('runs nested IF with THEN and ELSE on their own lines', () => {
    const src = `
DECLARE N : INTEGER
INPUT N
IF N > 0
  THEN
    OUTPUT "positive"
  ELSE
    IF N = 0
      THEN
        OUTPUT "zero"
      ELSE
        OUTPUT "negative"
    ENDIF
ENDIF`;
    expect(out(src, ['5'])).toEqual(['positive']);
    expect(out(src, ['0'])).toEqual(['zero']);
    expect(out(src, ['-3'])).toEqual(['negative']);
  });

  it('CASE tests values in order and the first match wins (no fall-through)', () => {
    const src = `
DECLARE N : INTEGER
N ← 2
CASE OF N
  1 : OUTPUT "one"
  2 : OUTPUT "two"
      OUTPUT "still two"
  2 : OUTPUT "second two"
  OTHERWISE OUTPUT "other"
ENDCASE`;
    const result = compile(src);
    expect(result.diagnostics.some((d) => /never run/.test(d.message))).toBe(true);
    expect(out(src)).toEqual(['two', 'still two']);
  });

  it('CASE uses OTHERWISE when nothing matches, with or without a colon', () => {
    expect(out('CASE OF 9\n 1 : OUTPUT "one"\n OTHERWISE : OUTPUT "other"\nENDCASE')).toEqual(['other']);
    expect(out('CASE OF -1\n -1 : OUTPUT "minus one"\nENDCASE')).toEqual(['minus one']);
  });
});

describe('iteration', () => {
  it('FOR counts up, down with negative STEP, and runs zero times when start is past end', () => {
    expect(out('DECLARE I : INTEGER\nFOR I ← 1 TO 3\n OUTPUT I\nNEXT I')).toEqual(['1', '2', '3']);
    expect(out('DECLARE I : INTEGER\nFOR I ← 10 TO 1 STEP -4\n OUTPUT I\nNEXT I')).toEqual(['10', '6', '2']);
    expect(out('DECLARE I : INTEGER\nFOR I ← 5 TO 1\n OUTPUT I\nNEXT I\nOUTPUT "done"')).toEqual(['done']);
  });

  it('leaves the counter on its last value after the loop', () => {
    expect(out('DECLARE I : INTEGER\nFOR I ← 1 TO 3\nNEXT I\nOUTPUT I')).toEqual(['3']);
  });

  it('rejects STEP 0 and a mismatched NEXT', () => {
    expect(err('DECLARE I : INTEGER\nFOR I ← 1 TO 3 STEP 0\nNEXT I').message).toMatch(/STEP 0/);
    expect(err('DECLARE I : INTEGER\nDECLARE J : INTEGER\nFOR I ← 1 TO 3\nNEXT J').message).toMatch(/doesn't match/);
  });

  it('REPEAT runs at least once; WHILE may run zero times', () => {
    expect(out('DECLARE X : INTEGER\nX ← 10\nREPEAT\n OUTPUT X\n X ← X + 1\nUNTIL X > 5')).toEqual(['10']);
    expect(out('DECLARE X : INTEGER\nX ← 10\nWHILE X < 5 DO\n OUTPUT X\nENDWHILE\nOUTPUT "end"')).toEqual(['end']);
  });

  it('stops an infinite loop with a clear message', () => {
    const result = runProgram('DECLARE X : INTEGER\nX ← 0\nWHILE TRUE DO\n X ← X + 1\nENDWHILE', [], { maxSteps: 1000 });
    expect(result.error?.message).toMatch(/loop that never ends/);
  });
});

describe('arrays', () => {
  it('checks bounds with a friendly message', () => {
    const e = err('DECLARE A : ARRAY[1:5] OF INTEGER\nA[6] ← 1');
    expect(e.message).toBe('Index 6 is outside the bounds of A (1 to 5)');
    expect(e.line).toBe(2);
  });

  it('supports non-1 lower bounds and 2D arrays', () => {
    expect(out('DECLARE A : ARRAY[0:2] OF INTEGER\nA[0] ← 7\nOUTPUT A[0]')).toEqual(['7']);
    expect(out('DECLARE G : ARRAY[1:2, 1:3] OF CHAR\nG[2, 3] ← \'X\'\nOUTPUT G[2, 3]')).toEqual(['X']);
  });

  it('reports reading an element that has no value', () => {
    expect(err('DECLARE A : ARRAY[1:3] OF INTEGER\nOUTPUT A[2]').message).toBe('A[2] has no value yet');
  });
});

describe('INPUT', () => {
  it('converts input to the declared type', () => {
    expect(out('DECLARE B : BOOLEAN\nINPUT B\nOUTPUT NOT B', ['true'])).toEqual(['FALSE']);
    expect(out('DECLARE R : REAL\nINPUT R\nOUTPUT R * 2', ['1.25'])).toEqual(['2.5']);
  });

  it('gives a clear error when input has the wrong type', () => {
    expect(err('DECLARE N : INTEGER\nINPUT N', ['seven']).message).toMatch(/needs a whole number, but the input was "seven"/);
  });
});

describe('subroutines', () => {
  it('passes parameters by value', () => {
    const src = `
PROCEDURE Change(X : INTEGER)
  X ← 99
ENDPROCEDURE
DECLARE N : INTEGER
N ← 1
CALL Change(N)
OUTPUT N`;
    expect(out(src)).toEqual(['1']);
  });

  it('lets procedures use global variables', () => {
    const src = `
PROCEDURE AddOne
  Total ← Total + 1
ENDPROCEDURE
DECLARE Total : INTEGER
Total ← 5
CALL AddOne
OUTPUT Total`;
    expect(out(src)).toEqual(['6']);
  });

  it('reports a function that reaches ENDFUNCTION at runtime and in the checker', () => {
    const src = 'FUNCTION F RETURNS INTEGER\n  OUTPUT "x"\nENDFUNCTION\nOUTPUT F()';
    expect(compile(src).diagnostics[0]?.message).toMatch(/never RETURNs/);
  });

  it('stops runaway recursion', () => {
    const src = 'FUNCTION F(N : INTEGER) RETURNS INTEGER\n  RETURN F(N + 1)\nENDFUNCTION\nOUTPUT F(1)';
    expect(err(src).message).toMatch(/call itself forever/);
  });
});

describe('library routines', () => {
  it('ROUND rounds halves away from zero and handles 1.005', () => {
    expect(out('OUTPUT ROUND(2.5, 0), " ", ROUND(-2.5, 0), " ", ROUND(1.005, 2), " ", ROUND(6.97354, 2)')).toEqual([
      '3 -3 1.01 6.97',
    ]);
  });

  it('SUBSTRING is 1-based and checks its range', () => {
    expect(out('OUTPUT SUBSTRING("Computer", 4, 3)')).toEqual(['put']);
    expect(err('OUTPUT SUBSTRING("Hi", 2, 5)').message).toMatch(/has only 2/);
  });

  it('RANDOM returns a REAL from 0 to 1', () => {
    const result = runProgram('DECLARE R : REAL\nR ← RANDOM()\nOUTPUT R', [], { random: () => 0.25 });
    expect(result.output).toEqual(['0.25']);
  });
});

describe('files', () => {
  it('opening FOR WRITE wipes the existing contents', () => {
    const result = runProgram('OPENFILE "F.txt" FOR WRITE\nWRITEFILE "F.txt", "new"\nCLOSEFILE "F.txt"', [], {
      files: { 'F.txt': ['old 1', 'old 2'] },
    });
    expect(result.files['F.txt']).toEqual(['new']);
  });

  it('allows a file to be open in one mode only', () => {
    expect(err('OPENFILE "F.txt" FOR WRITE\nOPENFILE "F.txt" FOR READ').message).toMatch(/one mode at a time/);
  });

  it('rejects reading a file opened for writing, and reading past the end', () => {
    expect(err('DECLARE L : STRING\nOPENFILE "F.txt" FOR WRITE\nREADFILE "F.txt", L').message).toMatch(/open FOR WRITE/);
    const result = runProgram('DECLARE L : STRING\nOPENFILE "F.txt" FOR READ\nREADFILE "F.txt", L\nREADFILE "F.txt", L', [], {
      files: { 'F.txt': ['only line'] },
    });
    expect(result.error?.message).toMatch(/no more lines/);
  });

  it('reports a missing file and suggests a near match', () => {
    const result = runProgram('OPENFILE "data.txt" FOR READ', [], { files: { 'Data.txt': [] } });
    expect(result.error?.message).toMatch(/did you mean "Data.txt"/);
  });
});

describe('syntax errors', () => {
  const syntax = (src: string) => compile(src).diagnostics[0];

  it('explains lowercase keywords', () => {
    expect(syntax('output "hi"')?.message).toBe('Keywords are written in capitals: write OUTPUT');
  });

  it('points to the IF that is missing its ENDIF', () => {
    expect(syntax('IF TRUE THEN\n OUTPUT 1\n')?.message).toBe('Expected ENDIF to close the IF on line 1');
  });

  it('rejects CONSTANT with an expression', () => {
    expect(syntax('CONSTANT Rate ← 2 * 3')?.message).toMatch(/literal value/);
  });

  it('asks for CALL when a procedure is used on its own', () => {
    expect(syntax('PROCEDURE P\nENDPROCEDURE\nP()')?.message).toMatch(/CALL P/);
  });

  it('rejects = for assignment', () => {
    expect(syntax('DECLARE X : INTEGER\nX = 1')?.message).toMatch(/not =/);
  });

  it('keeps procedures out of other blocks', () => {
    expect(syntax('IF TRUE THEN\nPROCEDURE P\nENDPROCEDURE\nENDIF')?.message).toMatch(/start of the program/);
  });
});
