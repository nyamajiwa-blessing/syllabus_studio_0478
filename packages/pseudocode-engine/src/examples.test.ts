import { describe, expect, it } from 'vitest';
import { compile, EXAMPLES, runProgram } from './index';

describe('example library (golden tests)', () => {
  it('has unique ids', () => {
    expect(new Set(EXAMPLES.map((e) => e.id)).size).toBe(EXAMPLES.length);
  });

  for (const example of EXAMPLES) {
    describe(example.title, () => {
      it('compiles with no errors or warnings', () => {
        const { diagnostics } = compile(example.source);
        expect(diagnostics).toEqual([]);
      });

      it('produces the expected output', () => {
        const result = runProgram(example.source, example.inputs, { files: example.files });
        expect(result.error).toBeUndefined();
        expect(result.status).toBe('finished');
        expect(result.output).toEqual(example.expectedOutput);
      });
    });
  }
});
