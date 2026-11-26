import { describe, expect, it } from 'vitest';
import { compile } from './index';

const messages = (src: string, undeclared: 'error' | 'warning' = 'error') =>
  compile(src, { undeclared }).diagnostics.map((d) => `${d.severity}: ${d.message}`);

describe('exam-style checker', () => {
  it('warns about identifiers with underscores or a lowercase first letter', () => {
    const m = messages('DECLARE total_marks : INTEGER\nDECLARE count : INTEGER');
    expect(m).toContain('warning: Identifiers use letters and digits only, no underscores: try TotalMarks');
    expect(m).toContain('warning: Identifiers start with a capital letter: Count');
  });

  it('warns when one identifier is spelled with different capitals', () => {
    const m = messages('DECLARE Countdown : INTEGER\nCountDown ← 1');
    expect(m.some((x) => x.startsWith('warning: CountDown and Countdown are the same identifier'))).toBe(true);
  });

  it('warns about keywords used as identifiers', () => {
    expect(messages('DECLARE Output : INTEGER')).toContain(
      'warning: Output is the same as the keyword OUTPUT; choose a different variable name',
    );
  });

  it('treats undeclared variables as errors or warnings, as configured', () => {
    expect(messages('X ← 1')).toEqual(['error: X has not been declared. Add DECLARE X : <type>.']);
    expect(messages('X ← 1', 'warning')).toEqual(['warning: X has not been declared. Add DECLARE X : <type>.']);
  });

  it('warns when subroutines are defined after the main program starts', () => {
    expect(messages('DECLARE X : INTEGER\nPROCEDURE P\nENDPROCEDURE')).toContain(
      'warning: Define procedures and functions at the start of the program, before the main program',
    );
  });

  it('warns about more than three parameters', () => {
    expect(messages('PROCEDURE P(A : INTEGER, B : INTEGER, C : INTEGER, D : INTEGER)\nENDPROCEDURE')[0]).toMatch(
      /4 parameters; 0478 subroutines have at most 3/,
    );
  });

  it('warns about more than three levels of nesting', () => {
    const src = `
DECLARE I : INTEGER
FOR I ← 1 TO 2
  IF I > 0 THEN
    WHILE FALSE DO
      REPEAT
        OUTPUT I
      UNTIL TRUE
    ENDWHILE
  ENDIF
NEXT I`;
    expect(messages(src)).toContain('warning: More than 3 levels of nesting. Exam answers should keep to 3 or fewer.');
  });

  it('warns when CALL is used with a function', () => {
    const m = messages('FUNCTION F RETURNS INTEGER\n RETURN 1\nENDFUNCTION\nCALL F');
    expect(m[0]).toMatch(/^warning: CALL is used with procedures/);
  });

  it('reports errors that would stop the program', () => {
    const src = `
PROCEDURE P(X : INTEGER)
ENDPROCEDURE
CONSTANT Max ← 10
DECLARE A : ARRAY[1:3] OF INTEGER
DECLARE A : INTEGER
Max ← 11
CALL P(1, 2)
OUTPUT P(1)
OUTPUT A
OUTPUT Nope(1)
OUTPUT length("x")
RETURN 1`;
    const m = messages(src);
    expect(m).toEqual(
      expect.arrayContaining([
        'error: A is already declared on line 5',
        "error: Max is a CONSTANT, so you can't assign to it",
        'error: P takes 1 parameter, but 2 were given',
        "error: P is a procedure, so it doesn't give back a value. Use CALL P(…)",
        'error: A is an array: say which element, e.g. A[1]',
        'error: There is no function called Nope',
        'error: Library routines are written in capitals: LENGTH',
        'error: RETURN can only be used inside a FUNCTION',
      ]),
    );
  });

  it('gives no diagnostics for a clean program', () => {
    expect(messages('DECLARE Total : INTEGER\nTotal ← 0\nOUTPUT Total')).toEqual([]);
  });
});
