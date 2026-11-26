import type { CheckDigitAlgorithm } from '@ss/question-engine';
import { verifyCode } from './checkdigit';

/**
 * Validation checks (syllabus 7.5(a)): automatic checks that data entered is
 * reasonable and sensible. They can't tell whether it is actually correct.
 */
export type Check =
  | { kind: 'presence' }
  | { kind: 'type'; dataType: 'integer' | 'real' }
  | { kind: 'range'; min: number; max: number }
  | { kind: 'length'; min: number; max: number }
  /** Format mask: L = letter, N = digit, A = letter or digit; anything else must appear as written. */
  | { kind: 'format'; mask: string }
  | { kind: 'check-digit'; algorithm: CheckDigitAlgorithm };

export type CheckKind = Check['kind'];

export const CHECK_NAMES: Record<CheckKind, string> = {
  presence: 'Presence check',
  type: 'Type check',
  range: 'Range check',
  length: 'Length check',
  format: 'Format check',
  'check-digit': 'Check digit',
};

export interface CheckResult {
  check: Check;
  passed: boolean;
  /** Why it failed (or what it confirmed). */
  message: string;
}

const isInteger = (s: string) => /^[+-]?\d+$/.test(s.trim());
const isNumber = (s: string) => /^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(s.trim());

/** "LLNNNN" → "2 letters, then 4 digits". */
export function describeMask(mask: string): string {
  const runs: { ch: string; n: number }[] = [];
  for (const ch of mask) {
    const last = runs[runs.length - 1];
    if (last && last.ch === ch) last.n++;
    else runs.push({ ch, n: 1 });
  }
  const word = (ch: string, n: number) => {
    if (ch === 'L') return `${n} letter${n > 1 ? 's' : ''}`;
    if (ch === 'N') return `${n} digit${n > 1 ? 's' : ''}`;
    if (ch === 'A') return `${n} letter${n > 1 ? 's' : ''} or digit${n > 1 ? 's' : ''}`;
    return n > 1 ? `${n} × "${ch}"` : `"${ch}"`;
  };
  return runs.map((r) => word(r.ch, r.n)).join(', then ');
}

export function describeCheck(c: Check): string {
  switch (c.kind) {
    case 'presence':
      return 'Presence check: something must be entered.';
    case 'type':
      return `Type check: must be ${c.dataType === 'integer' ? 'a whole number' : 'a number'}.`;
    case 'range':
      return `Range check: must be from ${c.min} to ${c.max}.`;
    case 'length':
      return c.min === c.max ? `Length check: must be exactly ${c.min} characters.` : `Length check: must be ${c.min} to ${c.max} characters long.`;
    case 'format':
      return `Format check: must be ${describeMask(c.mask)} (${c.mask}).`;
    case 'check-digit':
      return `Check digit: the last digit must match the ${c.algorithm.name} calculation.`;
  }
}

function matchesMask(value: string, mask: string): boolean {
  if (value.length !== mask.length) return false;
  return [...mask].every((m, i) => {
    const ch = value[i] as string;
    if (m === 'L') return /[A-Za-z]/.test(ch);
    if (m === 'N') return /\d/.test(ch);
    if (m === 'A') return /[A-Za-z0-9]/.test(ch);
    return ch === m;
  });
}

export function runCheck(c: Check, value: string): CheckResult {
  const v = value.trim();
  const result = (passed: boolean, fail: string, ok = 'Passed.'): CheckResult => ({ check: c, passed, message: passed ? ok : fail });
  switch (c.kind) {
    case 'presence':
      return result(v !== '', 'Nothing has been entered.', 'Something has been entered.');
    case 'type':
      return c.dataType === 'integer'
        ? result(isInteger(v), `“${value}” isn't a whole number.`, 'It is a whole number.')
        : result(isNumber(v), `“${value}” isn't a number.`, 'It is a number.');
    case 'range': {
      if (!isNumber(v)) return result(false, `“${value}” isn't a number, so it can't be in the range ${c.min} to ${c.max}.`);
      const n = Number(v);
      return result(n >= c.min && n <= c.max, `${n} is ${n < c.min ? 'below' : 'above'} the range ${c.min} to ${c.max}.`, `${n} is within ${c.min} to ${c.max}.`);
    }
    case 'length':
      return result(
        value.length >= c.min && value.length <= c.max,
        `It is ${value.length} character${value.length === 1 ? '' : 's'} long; it must be ${c.min === c.max ? `exactly ${c.min}` : `${c.min} to ${c.max}`}.`,
        `It is ${value.length} characters long.`,
      );
    case 'format':
      return result(matchesMask(v, c.mask), `It doesn't match the format ${c.mask} (${describeMask(c.mask)}).`, `It matches ${c.mask}.`);
    case 'check-digit': {
      const check = verifyCode(c.algorithm, v);
      if (check.error) return result(false, check.error);
      return result(check.valid, `The check digit should be ${check.expected}, not ${check.given}: a digit has probably been typed wrongly.`, 'The check digit is correct.');
    }
  }
}

/**
 * Run every check. If the field is empty and there is no presence check, it is
 * optional, so the other checks are skipped.
 */
export function validate(value: string, checks: readonly Check[]): { valid: boolean; results: CheckResult[] } {
  const empty = value.trim() === '';
  const results = checks.filter((c) => !(empty && c.kind !== 'presence')).map((c) => runCheck(c, value));
  return { valid: results.every((r) => r.passed), results };
}

// ---- pseudocode export ---------------------------------------------------------------------

/**
 * Write a validation loop for a field in 0478 pseudocode: keep asking until every
 * check passes. Integer and real fields use INPUT into a numeric variable, which
 * acts as the type check.
 */
export function validationPseudocode(field: string, checks: readonly Check[], numeric?: 'integer' | 'real'): string {
  const id = field.replace(/[^A-Za-z0-9]/g, '').replace(/^[^A-Za-z]+/, '') || 'Value';
  const name = id.charAt(0).toUpperCase() + id.slice(1);
  const type = numeric === 'integer' ? 'INTEGER' : numeric === 'real' ? 'REAL' : 'STRING';
  const lines: string[] = [
    `// Validation for ${field}: keep asking until the data passes every check`,
    `DECLARE ${name} : ${type}`,
    'DECLARE Valid : BOOLEAN',
    'REPEAT',
    `    OUTPUT "Enter ${field}"`,
    `    INPUT ${name}`,
    '    Valid ← TRUE',
  ];
  const fail = (message: string, indent: string) => [`${indent}    THEN`, `${indent}        OUTPUT "${message.replace(/"/g, "'")}"`, `${indent}        Valid ← FALSE`];
  const charTest = (pos: number, m: string) => {
    const ch = `SUBSTRING(${name}, ${pos}, 1)`;
    if (m === 'L') return `(UCASE(${ch}) >= "A" AND UCASE(${ch}) <= "Z")`;
    if (m === 'N') return `(${ch} >= "0" AND ${ch} <= "9")`;
    if (m === 'A') return `((UCASE(${ch}) >= "A" AND UCASE(${ch}) <= "Z") OR (${ch} >= "0" AND ${ch} <= "9"))`;
    return `${ch} = "${m}"`;
  };

  for (const c of checks) {
    switch (c.kind) {
      case 'presence':
        if (type === 'STRING') lines.push(`    // Presence check`, `    IF ${name} = ""`, ...fail(`${field} must not be empty`, '    '), '    ENDIF');
        break;
      case 'type':
        lines.push(`    // Type check: INPUT into ${numeric === 'integer' ? 'an INTEGER' : 'a REAL'} variable only accepts ${numeric === 'integer' ? 'whole numbers' : 'numbers'}`);
        break;
      case 'range':
        if (type !== 'STRING') {
          lines.push('    // Range check', `    IF ${name} < ${c.min} OR ${name} > ${c.max}`, ...fail(`${field} must be from ${c.min} to ${c.max}`, '    '), '    ENDIF');
        }
        break;
      case 'length': {
        const cond = c.min === c.max ? `LENGTH(${name}) <> ${c.min}` : `LENGTH(${name}) < ${c.min} OR LENGTH(${name}) > ${c.max}`;
        const msg = c.min === c.max ? `${field} must be exactly ${c.min} characters` : `${field} must be ${c.min} to ${c.max} characters`;
        lines.push('    // Length check', `    IF ${cond}`, ...fail(msg, '    '), '    ENDIF');
        break;
      }
      case 'format': {
        // Check the length first, so SUBSTRING never reads past the end.
        const tests = [...c.mask].map((m, i) => charTest(i + 1, m)).join(' AND ');
        lines.push(
          `    // Format check: ${describeMask(c.mask)}`,
          `    IF LENGTH(${name}) <> ${c.mask.length}`,
          ...fail(`${field} must match the format ${c.mask}`, '    '),
          '      ELSE',
          `        IF NOT (${tests})`,
          ...fail(`${field} must match the format ${c.mask}`, '        '),
          '        ENDIF',
          '    ENDIF',
        );
        break;
      }
      case 'check-digit':
        lines.push('    // Check digit: work this out with the Check digits tool (not included here)');
        break;
    }
  }
  lines.push('UNTIL Valid', `OUTPUT "Accepted: ", ${name}`);
  return `${lines.join('\n')}\n`;
}
