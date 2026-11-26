import { createRng, type CheckDigitAlgorithm, type Difficulty, type Generator, type MarkResult, type Rng } from '@ss/question-engine';
import { CHECK_NAMES, describeCheck, runCheck, type Check, type CheckKind } from './checks';
import { computeCheckDigit, describeAlgorithm, verifyCode } from './checkdigit';
import { CATEGORIES, CATEGORY_LABELS, checkGiven, classify, DEFINITIONS, describeRule, textOfLength, type Category, type TestRule } from './testdata';

const one = (partId: string, ok: boolean, message: string): MarkResult => ({
  score: ok ? 1 : 0,
  maxScore: 1,
  perPartFeedback: [{ partId, awarded: ok ? 1 : 0, max: 1, message }],
});

// ---- scenarios -------------------------------------------------------------------------------

const RANGE_RULES: Omit<TestRule & { kind: 'range' }, 'kind'>[] = [
  { field: 'Age', min: 11, max: 18 },
  { field: 'Mark', min: 0, max: 100 },
  { field: 'Quantity', min: 1, max: 50 },
  { field: 'Temperature', min: -10, max: 40 },
  { field: 'Score', min: 1, max: 10 },
  { field: 'Floor', min: 0, max: 12 },
];

const LENGTH_RULES: Omit<TestRule & { kind: 'length' }, 'kind'>[] = [
  { field: 'Password', min: 8, max: 12 },
  { field: 'Username', min: 4, max: 10 },
  { field: 'Postcode', min: 6, max: 8 },
];

export function randomRule(rng: Rng, difficulty: Difficulty): TestRule {
  if (difficulty === 3 && rng.next() < 0.4) return { kind: 'length', ...rng.pick(LENGTH_RULES) };
  return { kind: 'range', ...rng.pick(RANGE_RULES) };
}

/** A value of the wanted category for a rule (as text). */
export function valueFor(rng: Rng, rule: TestRule, category: Category | 'wrong-type'): string {
  const make = (n: number) => (rule.kind === 'length' ? textOfLength(n, rng.int(0, 20)) : String(n));
  const span = rule.max - rule.min;
  switch (category) {
    case 'normal':
      return make(rng.int(rule.min + 1, rule.max - 1));
    case 'extreme':
      return make(rng.pick([rule.min, rule.max]));
    case 'boundary':
      return make(rng.pick([rule.min - 1, rule.max + 1]));
    case 'abnormal':
      // For text, too short could mean empty; use too long instead.
      if (rule.kind === 'length') return make(rule.max + rng.int(2, 5));
      return make(rng.next() < 0.5 ? rule.min - rng.int(2, Math.max(3, span)) : rule.max + rng.int(2, Math.max(3, span)));
    case 'wrong-type':
      return rule.kind === 'range' ? rng.pick(['ten', `${rule.min + 0.5}`, 'none', '']) || 'ten' : make(rule.min);
  }
}

/** A set of values covering every category, shuffled, for the classify activity. */
export function classifySet(seed: number, difficulty: Difficulty): { rule: TestRule; values: string[] } {
  const rng = createRng(seed);
  const rule = randomRule(rng, difficulty);
  const wanted: (Category | 'wrong-type')[] = ['normal', 'normal', 'extreme', 'extreme', 'boundary', 'boundary', 'abnormal', rule.kind === 'range' ? 'wrong-type' : 'abnormal'];
  const values = [...new Set(wanted.map((c) => valueFor(rng, rule, c)))];
  return { rule, values: rng.shuffle(values.filter((v) => v.trim() !== '')) };
}

interface CheckScenario {
  kind: CheckKind;
  text: string;
}

const CHECK_SCENARIOS: CheckScenario[] = [
  { kind: 'presence', text: 'A website will not let you continue until you have typed something in the Surname box.' },
  { kind: 'presence', text: 'An online form shows “This field is required” when the email box is left empty.' },
  { kind: 'range', text: 'A school system rejects any exam mark that is less than 0 or more than 100.' },
  { kind: 'range', text: 'A thermostat only accepts temperatures from 5 to 30 degrees.' },
  { kind: 'length', text: 'A password must contain at least 8 characters and no more than 16.' },
  { kind: 'length', text: 'A UK mobile phone number must be exactly 11 characters long.' },
  { kind: 'type', text: 'A program rejects the input “twelve” because the number of tickets must be a whole number.' },
  { kind: 'type', text: 'A spreadsheet will only accept numbers, not letters, in the Price column.' },
  { kind: 'format', text: 'A student code must be two letters followed by four digits, for example AB1234.' },
  { kind: 'format', text: 'A date must be entered as DD/MM/YYYY, with the slashes in the right places.' },
  { kind: 'check-digit', text: 'The last digit of a book’s ISBN is calculated from the other digits, so a mistyped digit can be spotted.' },
  { kind: 'check-digit', text: 'A barcode scanner beeps an error because the final digit doesn’t match a calculation on the other digits.' },
];

const CHECK_OPTIONS = (Object.keys(CHECK_NAMES) as CheckKind[]).map((k) => CHECK_NAMES[k]);

// ---- generators ------------------------------------------------------------------------------

/** M8 question generators. `algorithms` are the check-digit schemes to use (the bundled pack, or a teacher's). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function makeValidationGenerators(algorithms: readonly CheckDigitAlgorithm[]): Generator<any, any>[] {
  const whichCheck: Generator<{ kind: CheckKind }, Record<string, string>> = {
    id: 'validation.which-check',
    title: 'Naming validation checks',
    syllabusRefs: ['7.5(a)'],
    generate(seed, difficulty) {
      const s = createRng(seed).pick(CHECK_SCENARIOS);
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '7.5(a)',
        prompt: `${s.text} Which type of validation check is this?`,
        parts: [{ id: 'check', label: 'Validation check', kind: 'choice', options: CHECK_OPTIONS }],
        inputs: {},
        expected: { kind: s.kind },
        markScheme: [{ id: 'check', description: CHECK_NAMES[s.kind], marks: 1 }],
        hints: ['Presence: is anything there? Range: between two values? Length: how many characters? Type: number or text? Format: a pattern? Check digit: calculated from the other digits?'],
        workedSolution: [`${CHECK_NAMES[s.kind]}: ${checkPurpose(s.kind)}`],
      };
    },
    mark(r, e) {
      const ok = r.check === CHECK_NAMES[e.kind];
      return one('check', ok, ok ? `Correct: ${checkPurpose(e.kind)}` : `This is a ${CHECK_NAMES[e.kind].toLowerCase()}: ${checkPurpose(e.kind)}`);
    },
  };

  const rejectedBy: Generator<{ failing: CheckKind; explanation: string }, Record<string, string>> = {
    id: 'validation.rejected-by',
    title: 'Which check rejects the data?',
    syllabusRefs: ['7.5(a)'],
    generate(seed, difficulty) {
      const rng = createRng(seed);
      const cases: { field: string; checks: Check[]; values: string[] }[] = [
        { field: 'Age', checks: [{ kind: 'presence' }, { kind: 'type', dataType: 'integer' }, { kind: 'range', min: 11, max: 18 }], values: ['', 'eleven', '25', '9'] },
        { field: 'StudentCode', checks: [{ kind: 'presence' }, { kind: 'length', min: 6, max: 6 }, { kind: 'format', mask: 'LLNNNN' }], values: ['', 'AB123', 'AB12345', '12ABCD', 'A12345'] },
        { field: 'Password', checks: [{ kind: 'presence' }, { kind: 'length', min: 8, max: 12 }], values: ['', 'cat', 'correcthorsebattery'] },
      ];
      const c = rng.pick(cases);
      const value = rng.pick(c.values);
      // The first check (in the order listed) that fails is the one that rejects it.
      const failing = c.checks.map((k) => ({ k, r: runCheck(k, value) })).find((x) => !x.r.passed) as { k: Check; r: { message: string } };
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '7.5(a)',
        prompt: `The ${c.field} field has these validation checks, applied in this order:\n${c.checks.map((k) => `• ${describeCheck(k)}`).join('\n')}\nThe data entered is “${value}”. Which check rejects it first?`,
        parts: [{ id: 'check', label: 'Check that rejects it', kind: 'choice', options: c.checks.map((k) => CHECK_NAMES[k.kind]) }],
        inputs: {},
        expected: { failing: failing.k.kind, explanation: failing.r.message },
        markScheme: [{ id: 'check', description: CHECK_NAMES[failing.k.kind], marks: 1 }],
        hints: ['Apply the checks one at a time, in order. Stop at the first one that fails.'],
        workedSolution: [`${CHECK_NAMES[failing.k.kind]}: ${failing.r.message}`],
      };
    },
    mark(r, e) {
      const ok = r.check === CHECK_NAMES[e.failing];
      return one('check', ok, ok ? `Correct. ${e.explanation}` : `The ${CHECK_NAMES[e.failing].toLowerCase()} rejects it first. ${e.explanation}`);
    },
  };

  const classifyValue: Generator<{ rule: TestRule; value: string; categories: Category[]; explanation: string }, Record<string, string>> = {
    id: 'testdata.classify',
    title: 'Classifying test data',
    syllabusRefs: ['7.6'],
    generate(seed, difficulty) {
      const rng = createRng(seed);
      const rule = randomRule(rng, difficulty);
      const value = valueFor(rng, rule, rng.pick(['normal', 'extreme', 'boundary', 'abnormal'] as const));
      const c = classify(rule, value);
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '7.6',
        prompt: `${describeRule(rule)} What type of test data is “${value}”?`,
        parts: [{ id: 'category', label: 'Type of test data', kind: 'choice', options: CATEGORIES.map((x) => CATEGORY_LABELS[x]) }],
        inputs: { rule, value },
        expected: { rule, value, categories: c.categories, explanation: c.explanation },
        markScheme: [{ id: 'category', description: c.categories.map((x) => CATEGORY_LABELS[x]).join(' or '), marks: 1 }],
        hints: [DEFINITIONS.extreme, DEFINITIONS.boundary],
        workedSolution: [c.explanation, ...c.categories.map((x) => DEFINITIONS[x])],
      };
    },
    mark(r, e) {
      const chosen = CATEGORIES.find((x) => CATEGORY_LABELS[x] === r.category);
      const ok = !!chosen && e.categories.includes(chosen);
      return one('category', ok, `${ok ? 'Correct. ' : ''}${e.explanation}${!ok && chosen ? ` ${DEFINITIONS[chosen]}` : ''}`);
    },
  };

  const giveTestData: Generator<{ rule: TestRule }, Record<string, string>> = {
    id: 'testdata.give',
    title: 'Choosing test data',
    syllabusRefs: ['7.6'],
    generate(seed, difficulty) {
      const rule = randomRule(createRng(seed), difficulty);
      const unit = rule.kind === 'length' ? ' (type text of the right length)' : '';
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '7.6',
        prompt: `${describeRule(rule)} Give one example of each type of test data${unit}. For boundary data, give the pair of values, separated by a comma.`,
        parts: CATEGORIES.map((x) => ({ id: x, label: `${CATEGORY_LABELS[x]}${x === 'boundary' ? ' (two values)' : ''}`, kind: 'text' as const })),
        inputs: { rule },
        expected: { rule },
        markScheme: [
          { id: 'normal', description: rule.kind === 'range' ? String(Math.round((rule.min + rule.max) / 2)) : textOfLength(rule.min + 1), marks: 1 },
          { id: 'abnormal', description: rule.kind === 'range' ? String(rule.max + 10) : textOfLength(rule.max + 4), marks: 1 },
          { id: 'extreme', description: rule.kind === 'range' ? String(rule.max) : textOfLength(rule.max), marks: 1 },
          {
            id: 'boundary',
            description: rule.kind === 'range' ? `${rule.max}, ${rule.max + 1}` : `${textOfLength(rule.max)}, ${textOfLength(rule.max + 1)}`,
            marks: 1,
          },
        ],
        hints: CATEGORIES.map((x) => DEFINITIONS[x]),
        workedSolution: [
          `Normal: any value inside the limits, e.g. ${rule.kind === 'range' ? Math.round((rule.min + rule.max) / 2) : `${rule.min + 1} characters`}.`,
          `Abnormal: a value that should be rejected, e.g. ${rule.kind === 'range' ? `${rule.max + 10} or “ten”` : `${rule.max + 4} characters`}.`,
          `Extreme: ${rule.min} or ${rule.max}${rule.kind === 'length' ? ' characters' : ''}.`,
          `Boundary: ${rule.min - 1} and ${rule.min}, or ${rule.max} and ${rule.max + 1}${rule.kind === 'length' ? ' characters' : ''}.`,
        ],
      };
    },
    mark(r, e) {
      const parts = CATEGORIES.map((x) => {
        const check = checkGiven(e.rule, x, r[x] ?? '');
        return { partId: x, awarded: check.ok ? 1 : 0, max: 1, message: `${CATEGORY_LABELS[x]}: ${check.message}` };
      });
      return { score: parts.reduce((s, p) => s + p.awarded, 0), maxScore: 4, perPartFeedback: parts };
    },
  };

  const calculate: Generator<{ alg: CheckDigitAlgorithm; data: string; answer: string }, string> = {
    id: 'checkdigit.calculate',
    title: 'Calculating a check digit',
    syllabusRefs: ['2.2.3'],
    generate(seed, difficulty) {
      const rng = createRng(seed);
      // Short codes first; longer ones (ISBN-13) at higher difficulty.
      const pool = algorithms.filter((a) => (difficulty === 1 ? a.dataLength <= 6 : difficulty === 2 ? a.dataLength <= 9 : true));
      const alg = rng.pick(pool.length ? pool : algorithms);
      const data = Array.from({ length: alg.dataLength }, () => rng.int(0, 9)).join('');
      const w = computeCheckDigit(alg, data);
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '2.2.3',
        prompt: `${alg.name}: ${describeAlgorithm(alg)}${alg.tenSymbol ? ` A check digit of 10 is written ${alg.tenSymbol}.` : ''} Calculate the check digit for ${data}.`,
        inputs: { alg, data },
        expected: { alg, data, answer: w.char },
        markScheme: [{ id: 'answer', description: w.char, marks: 1 }],
        hints: ['Write the weights under the digits, multiply each pair, then add up the products.'],
        workedSolution: w.steps,
      };
    },
    mark(r, e) {
      const ok = r.trim().toUpperCase() === e.answer;
      return one('answer', ok, ok ? 'Correct.' : `The check digit is ${e.answer}. ${computeCheckDigit(e.alg, e.data).steps.slice(1).join(' ')}`);
    },
  };

  const validCode: Generator<{ alg: CheckDigitAlgorithm; code: string; valid: boolean; expected: string }, Record<string, string>> = {
    id: 'checkdigit.verify',
    title: 'Is this code valid?',
    syllabusRefs: ['2.2.3'],
    generate(seed, difficulty) {
      const rng = createRng(seed);
      const pool = algorithms.filter((a) => (difficulty === 1 ? a.dataLength <= 6 : true));
      const alg = rng.pick(pool.length ? pool : algorithms);
      const data = Array.from({ length: alg.dataLength }, () => rng.int(0, 9)).join('');
      const right = computeCheckDigit(alg, data).char;
      let code = data + right;
      // Half the codes have a typing error: one changed digit or two swapped neighbours.
      if (rng.next() < 0.5) {
        const i = rng.int(0, data.length - 2);
        const swapped = data.slice(0, i) + data[i + 1] + data[i] + data.slice(i + 2);
        const changed = data.slice(0, i) + ((Number(data[i]) + rng.int(1, 9)) % 10) + data.slice(i + 1);
        code = (rng.next() < 0.5 && data[i] !== data[i + 1] ? swapped : changed) + right;
      }
      const check = verifyCode(alg, code);
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '2.2.3',
        prompt: `${alg.name}: ${describeAlgorithm(alg)} Is the code ${code} valid? (Its last character is the check digit.)`,
        parts: [{ id: 'valid', label: 'Is the code valid?', kind: 'choice', options: ['Valid', 'Not valid'] }],
        inputs: { alg, code },
        expected: { alg, code, valid: check.valid, expected: check.expected ?? '' },
        markScheme: [{ id: 'valid', description: check.valid ? 'Valid' : 'Not valid', marks: 1 }],
        hints: ['Work out the check digit from the other digits, then compare it with the last character.'],
        workedSolution: [...computeCheckDigit(alg, code.slice(0, -1)).steps, `The code ends in ${code.slice(-1)}, so it is ${check.valid ? 'valid' : 'not valid'}.`],
      };
    },
    mark(r, e) {
      const ok = (r.valid === 'Valid') === e.valid && !!r.valid;
      return one('valid', ok, `${ok ? 'Correct. ' : ''}The check digit should be ${e.expected} and the code ends in ${e.code.slice(-1)}, so it is ${e.valid ? 'valid' : 'not valid'}.`);
    },
  };

  const verification: Generator<{ method: 'double' | 'visual' | 'validation' }, Record<string, string>> = {
    id: 'verification.which',
    title: 'Verification checks',
    syllabusRefs: ['7.5(b)'],
    generate(seed, difficulty) {
      const scenarios: { method: 'double' | 'visual' | 'validation'; text: string }[] = [
        { method: 'double', text: 'A website asks you to type your new password twice, and only continues if both match.' },
        { method: 'double', text: 'Two clerks type in the same set of forms, and the computer flags any record where their entries differ.' },
        { method: 'visual', text: 'Before submitting, an online form shows everything you entered and asks you to read it and confirm it is correct.' },
        { method: 'visual', text: 'A data entry clerk compares what is on the screen with the paper form, line by line.' },
        { method: 'validation', text: 'A program rejects a date of birth in the future.' },
      ];
      const s = createRng(seed).pick(scenarios);
      return {
        generatorId: this.id,
        seed,
        difficulty,
        syllabusRef: '7.5(b)',
        prompt: `${s.text} Which check is this?`,
        parts: [{ id: 'method', label: 'Check', kind: 'choice', options: ['Double entry check', 'Visual check', 'Validation (not verification)'] }],
        inputs: {},
        expected: { method: s.method },
        markScheme: [{ id: 'method', description: methodName(s.method), marks: 1 }],
        hints: ['Verification checks that data has been copied or entered accurately. Validation checks that data is sensible.'],
        workedSolution: [methodWhy(s.method)],
      };
    },
    mark(r, e) {
      const ok = r.method === methodName(e.method);
      return one('method', ok, `${ok ? 'Correct. ' : ''}${methodWhy(e.method)}`);
    },
  };

  return [whichCheck, rejectedBy, verification, classifyValue, giveTestData, calculate, validCode];
}

function methodName(m: 'double' | 'visual' | 'validation'): string {
  return m === 'double' ? 'Double entry check' : m === 'visual' ? 'Visual check' : 'Validation (not verification)';
}

function methodWhy(m: 'double' | 'visual' | 'validation'): string {
  if (m === 'double') return 'Double entry: the data is entered twice and the two copies are compared, so a typing mistake in either is noticed.';
  if (m === 'visual') return 'Visual check: a person reads the data entered and compares it with the original, to confirm it was copied accurately.';
  return 'This is validation: an automatic check that the data is sensible. Verification checks that data has been entered or copied accurately.';
}

export function checkPurpose(kind: CheckKind): string {
  switch (kind) {
    case 'presence':
      return 'it makes sure data has been entered.';
    case 'range':
      return 'it makes sure a value lies between a lower and an upper limit.';
    case 'length':
      return 'it makes sure the data has the right number of characters.';
    case 'type':
      return 'it makes sure the data is of the right data type, e.g. a whole number.';
    case 'format':
      return 'it makes sure the data follows a set pattern of characters.';
    case 'check-digit':
      return 'a digit calculated from the other digits is used to spot typing errors.';
  }
}
