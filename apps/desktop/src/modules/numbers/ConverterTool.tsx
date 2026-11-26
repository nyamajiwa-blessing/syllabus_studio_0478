import { divisionSteps, hexTerms, nibbleSteps, parseBinary, parseDenary, parseHex, placeValues, subtractionSteps, toBinary, toHex } from '@ss/number-engine';
import { useState } from 'react';
import { BitRegister, Panel, Steps, toggleBit } from './BitRegister';

type Field = 'denary' | 'binary' | 'hex';
type Method = 'place' | 'subtract' | 'divide' | 'nibbles' | 'hex';

const METHODS: { value: Method; label: string }[] = [
  { value: 'place', label: 'Binary → denary (place values)' },
  { value: 'subtract', label: 'Denary → binary (subtract place values)' },
  { value: 'divide', label: 'Denary → binary (divide by 2)' },
  { value: 'nibbles', label: 'Binary ↔ hex (nibbles)' },
  { value: 'hex', label: 'Hex → denary (place values)' },
];

/** 1.1.2: convert between denary, binary and hex, with every method's working. */
export function ConverterTool() {
  const [bits, setBits] = useState<8 | 16>(8);
  const [value, setValue] = useState(90);
  const [texts, setTexts] = useState<Record<Field, string>>({ denary: '90', binary: toBinary(90, 8), hex: toHex(90, 2) });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [method, setMethod] = useState<Method>('place');
  const max = 2 ** bits - 1;

  const show = (v: number, width: 8 | 16 = bits) => {
    setValue(v);
    setTexts({ denary: String(v), binary: toBinary(v, width), hex: toHex(v, width / 4) });
    setErrors({});
  };

  const edit = (field: Field, text: string) => {
    setTexts((t) => ({ ...t, [field]: text }));
    const v = field === 'denary' ? parseDenary(text) : field === 'binary' ? (parseBinary(text)?.value ?? null) : parseHex(text);
    if (text.trim() === '') return;
    if (v === null) {
      setErrors({ [field]: field === 'binary' ? 'Use only 0 and 1' : field === 'hex' ? 'Use 0–9 and A–F' : 'Use a whole number' });
    } else if (v < 0 || v > max) {
      setErrors({ [field]: `Must be 0 to ${max} for ${bits} bits` });
    } else {
      setValue(v);
      setErrors({});
      setTexts({
        denary: field === 'denary' ? text : String(v),
        binary: field === 'binary' ? text : toBinary(v, bits),
        hex: field === 'hex' ? text : toHex(v, bits / 4),
      });
    }
  };

  const bin = toBinary(value, bits);
  const pvs = placeValues(bits);

  const field = (f: Field, label: string, hint: string) => (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium">{label}</span>
      <input
        value={texts[f]}
        onChange={(e) => edit(f, e.target.value)}
        onBlur={() => show(value)}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={!!errors[f]}
        className="rounded-md border border-line bg-bg px-3 py-2 font-code text-lg aria-invalid:border-bad"
      />
      <span className={`text-xs ${errors[f] ? 'text-bad' : 'text-muted'}`}>{errors[f] ?? hint}</span>
    </label>
  );

  const working = (() => {
    switch (method) {
      case 'place': {
        const used = pvs.filter((_, i) => bin[i] === '1');
        return <Steps steps={[`Write the place values above the bits.`, `Add the place values with a 1 under them: ${used.join(' + ') || '0'} = ${value}.`]} />;
      }
      case 'subtract':
        return (
          <Steps
            steps={subtractionSteps(value, bits).map((s) =>
              s.bit ? `${s.placeValue} fits: write 1, leaving ${s.remaining}.` : `${s.placeValue} doesn't fit: write 0.`,
            )}
          />
        );
      case 'divide': {
        const steps = divisionSteps(value, 2);
        return (
          <>
            <table className="font-code text-sm">
              <tbody>
                {steps.map((s, i) => (
                  <tr key={i}>
                    <td className="pr-3 text-right">{s.dividend} ÷ 2 =</td>
                    <td className="pr-3">{s.quotient}</td>
                    <td className="text-muted">remainder</td>
                    <td className="pl-2 font-bold text-accent">{s.remainder}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-sm">
              Read the remainders from the bottom up: <span className="font-code font-bold">{steps.map((s) => s.remainder).reverse().join('')}</span>, then pad with 0s to {bits} bits:{' '}
              <span className="font-code font-bold">{bin}</span>.
            </p>
          </>
        );
      }
      case 'nibbles':
        return (
          <div className="flex flex-wrap gap-3">
            {nibbleSteps(bin).map((s, i) => (
              <div key={i} className="rounded-md border border-line px-3 py-2 text-center font-code">
                <div className="text-lg">{s.nibble}</div>
                <div className="text-sm text-muted">= {s.value}</div>
                <div className="text-xl font-bold text-accent">{s.hex}</div>
              </div>
            ))}
          </div>
        );
      case 'hex': {
        const terms = hexTerms(toHex(value, bits / 4));
        return (
          <Steps
            steps={[
              ...terms.map((t) => `${t.digit} (= ${t.value}) × ${t.placeValue} = ${t.product}`),
              `Add: ${terms.map((t) => t.product).join(' + ')} = ${value}.`,
            ]}
          />
        );
      }
    }
  })();

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Computers store everything in binary because their circuits have two states, on (1) and off (0). Hexadecimal is a shorter way for people to write binary:
        each hex digit stands for exactly 4 bits.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-muted">Register size</span>
        {([8, 16] as const).map((b) => (
          <button
            key={b}
            type="button"
            aria-pressed={bits === b}
            onClick={() => {
              setBits(b);
              show(Math.min(value, 2 ** b - 1), b);
            }}
            className="rounded-md border border-line px-3 py-1 text-sm aria-pressed:border-accent aria-pressed:bg-accent/10"
          >
            {b}-bit
          </button>
        ))}
        <span className="text-sm text-muted">Values 0 to {max}</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {field('denary', 'Denary', 'Base 10')}
        {field('binary', 'Binary', 'Base 2: click the bits below too')}
        {field('hex', 'Hexadecimal', 'Base 16: digits 0–9, A–F')}
      </div>
      <div className="overflow-x-auto">
        <BitRegister bits={bin} onToggle={(i) => show(parseInt(toggleBit(bin, i), 2))} />
      </div>
      <Panel title="Working">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Method">
          {METHODS.map((m) => (
            <button
              key={m.value}
              type="button"
              role="tab"
              aria-selected={method === m.value}
              onClick={() => setMethod(m.value)}
              className="rounded-md border border-line px-2 py-1 text-xs aria-selected:border-accent aria-selected:bg-accent/10 aria-selected:font-semibold"
            >
              {m.label}
            </button>
          ))}
        </div>
        {working}
      </Panel>
    </div>
  );
}
