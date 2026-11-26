/**
 * Test data (syllabus 7.6): normal, abnormal, extreme and boundary data for a rule.
 *
 * TODO(syllabus wording): replace these definitions with the exact wording from
 * the 0478 syllabus, so the feedback quotes it word for word (plan §5, M8).
 */
export type Category = 'normal' | 'abnormal' | 'extreme' | 'boundary';

export const CATEGORIES: readonly Category[] = ['normal', 'abnormal', 'extreme', 'boundary'];

export const DEFINITIONS: Record<Category, string> = {
  normal: 'Normal data is data that should be accepted by the program.',
  abnormal: 'Abnormal data is data that should be rejected: it is outside the acceptable limits, or of the wrong type.',
  extreme: 'Extreme data is the largest and smallest values that should be accepted.',
  boundary:
    'Boundary data is the largest or smallest value that should be accepted, together with the corresponding smallest or largest value that should be rejected.',
};

export const CATEGORY_LABELS: Record<Category, string> = { normal: 'Normal', abnormal: 'Abnormal', extreme: 'Extreme', boundary: 'Boundary' };

/** A rule to test: a whole-number range, or a length limit on text. */
export type TestRule = { kind: 'range'; field: string; min: number; max: number } | { kind: 'length'; field: string; min: number; max: number };

export function describeRule(r: TestRule): string {
  return r.kind === 'range'
    ? `${r.field} must be a whole number from ${r.min} to ${r.max}.`
    : `${r.field} must be from ${r.min} to ${r.max} characters long.`;
}

/** The measure a value is judged on: the number itself, or its length. Null when it can't be judged (wrong type). */
function measure(rule: TestRule, value: string): number | null {
  if (rule.kind === 'length') return value.length;
  return /^[+-]?\d+$/.test(value.trim()) ? Number(value.trim()) : null;
}

export interface Classification {
  /** Every category this value fits. Extreme values are also one half of a boundary pair, and rejected boundary values are also abnormal. */
  categories: Category[];
  /** The category to give first. */
  main: Category;
  accepted: boolean;
  explanation: string;
}

export function classify(rule: TestRule, value: string): Classification {
  const m = measure(rule, value);
  const what = rule.kind === 'length' ? `It is ${m} character${m === 1 ? '' : 's'} long` : `${value.trim()}`;
  if (m === null) {
    return { categories: ['abnormal'], main: 'abnormal', accepted: false, explanation: `“${value}” isn't a whole number, so it should be rejected: abnormal.` };
  }
  if (m === rule.min || m === rule.max) {
    const side = m === rule.min ? 'smallest' : 'largest';
    const pair = m === rule.min ? rule.min - 1 : rule.max + 1;
    return {
      categories: ['extreme', 'boundary'],
      main: 'extreme',
      accepted: true,
      explanation: `${what}: the ${side} acceptable ${rule.kind === 'length' ? 'length' : 'value'}, so it is extreme data. It is also the accepted half of the boundary pair ${m === rule.min ? `${pair} and ${m}` : `${m} and ${pair}`}.`,
    };
  }
  if (m === rule.min - 1 || m === rule.max + 1) {
    return {
      categories: ['boundary', 'abnormal'],
      main: 'boundary',
      accepted: false,
      explanation: `${what}: just outside the limit, so it should be rejected. It is the rejected half of a boundary pair (${m === rule.min - 1 ? `${m} and ${rule.min}` : `${rule.max} and ${m}`}), and it is also abnormal.`,
    };
  }
  if (m > rule.min && m < rule.max) {
    return { categories: ['normal'], main: 'normal', accepted: true, explanation: `${what}: inside the limits, so it should be accepted: normal data.` };
  }
  return { categories: ['abnormal'], main: 'abnormal', accepted: false, explanation: `${what}: well outside the limits, so it should be rejected: abnormal data.` };
}

/** Is `category` a right answer for this value? */
export function fits(rule: TestRule, value: string, category: Category): boolean {
  return classify(rule, value).categories.includes(category);
}

/** A text value of the given length, for length rules. */
export function textOfLength(n: number, seed = 0): string {
  const words = 'sunflowerkeyboardlighthousebutterflypineapplesnowstorm';
  let out = '';
  for (let i = 0; i < n; i++) out += words[(seed * 7 + i) % words.length];
  return out;
}

export interface GivenCheck {
  ok: boolean;
  message: string;
}

/**
 * Check test data a learner has suggested for a category. Boundary data must be a
 * pair: an accepted limit and the rejected value next to it, e.g. "0, 1".
 */
export function checkGiven(rule: TestRule, category: Category, answer: string): GivenCheck {
  const values = answer.split(/[,;]|\band\b/).map((v) => v.trim()).filter(Boolean);
  if (values.length === 0) return { ok: false, message: 'Give a value.' };
  if (category === 'boundary') {
    if (values.length !== 2) return { ok: false, message: `Boundary data is a pair of values, e.g. ${rule.min - 1} and ${rule.min}.` };
    const ms = values.map((v) => measure(rule, v));
    const set = new Set(ms);
    const ok = (set.has(rule.min - 1) && set.has(rule.min)) || (set.has(rule.max) && set.has(rule.max + 1));
    return {
      ok,
      message: ok
        ? 'Correct: an accepted limit with the rejected value next to it.'
        : `Not a boundary pair. Use ${rule.min - 1} and ${rule.min}, or ${rule.max} and ${rule.max + 1}${rule.kind === 'length' ? ' characters' : ''}.`,
    };
  }
  const value = values[0] as string;
  const c = classify(rule, value);
  if (category === 'normal') {
    return c.accepted
      ? { ok: true, message: c.main === 'normal' ? 'Correct: it should be accepted.' : 'Accepted, but it is a limit; a value well inside the range shows normal data better.' }
      : { ok: false, message: `${value} should be rejected, so it isn't normal data.` };
  }
  if (category === 'extreme') {
    return c.main === 'extreme' ? { ok: true, message: 'Correct: it is an acceptable limit.' } : { ok: false, message: `Extreme data is ${rule.min} or ${rule.max}${rule.kind === 'length' ? ' characters' : ''}.` };
  }
  return c.accepted ? { ok: false, message: `${value} should be accepted, so it isn't abnormal.` } : { ok: true, message: 'Correct: it should be rejected.' };
}
