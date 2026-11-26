import { createRng, randomSetSeed } from '@ss/question-engine';
import { parseHex, spaced, toBinary, toHex } from '@ss/number-engine';
import { useMemo, useState } from 'react';
import { Panel } from './BitRegister';

/** 1.1.3: where hexadecimal is used, and why it's easier than binary for people. */
export function HexContextTool() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Hexadecimal is used wherever people need to read or write binary values: it is shorter, and easier to read and copy correctly. Each hex digit is exactly 4 bits.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <ColourCodes />
        <MacAddress />
        <ErrorCodes />
        <MemoryDump />
      </div>
    </div>
  );
}

function ColourCodes() {
  const [rgb, setRgb] = useState<[number, number, number]>([255, 140, 0]);
  const [text, setText] = useState('#FF8C00');
  const code = `#${rgb.map((c) => toHex(c, 2)).join('')}`;
  const names = ['Red', 'Green', 'Blue'] as const;

  const setChannel = (i: number, v: number) => {
    const next = rgb.map((c, j) => (j === i ? v : c)) as [number, number, number];
    setRgb(next);
    setText(`#${next.map((c) => toHex(c, 2)).join('')}`);
  };

  return (
    <Panel title="HTML colour codes">
      <div className="flex items-center gap-4">
        <div className="h-20 w-20 shrink-0 rounded-md border border-line" style={{ background: code }} aria-label={`Colour ${code}`} role="img" />
        <div className="space-y-1">
          <label className="flex items-center gap-2 text-sm">
            Code
            <input
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                const t = e.target.value.replace(/^#/, '');
                if (/^[0-9a-f]{6}$/i.test(t)) setRgb([0, 2, 4].map((i) => parseInt(t.slice(i, i + 2), 16)) as [number, number, number]);
              }}
              className="w-28 rounded-md border border-line bg-bg px-2 py-1 font-code"
            />
          </label>
          <p className="font-code text-2xl font-bold">
            #<span className="text-bad">{toHex(rgb[0], 2)}</span>
            <span className="text-good">{toHex(rgb[1], 2)}</span>
            <span className="text-accent">{toHex(rgb[2], 2)}</span>
          </p>
        </div>
      </div>
      {names.map((name, i) => (
        <label key={name} className="grid grid-cols-[3.5rem_1fr_11.5rem] items-center gap-2 text-sm">
          {name}
          <input type="range" min={0} max={255} value={rgb[i]} onChange={(e) => setChannel(i, Number(e.target.value))} aria-label={`${name} amount`} />
          <span className="font-code text-xs whitespace-nowrap">
            {rgb[i]} = {toHex(rgb[i] ?? 0, 2)} = {spaced(toBinary(rgb[i] ?? 0, 8))}
          </span>
        </label>
      ))}
      <p className="text-sm text-muted">Each colour is 3 bytes: red, green and blue, from 00 (none) to FF (255, full). 6 hex digits are much easier to type than 24 bits.</p>
    </Panel>
  );
}

function MacAddress() {
  const [seed, setSeed] = useState(4271);
  const bytes = useMemo(() => {
    const rng = createRng(seed);
    return Array.from({ length: 6 }, () => rng.int(0, 255));
  }, [seed]);
  const hex = bytes.map((b) => toHex(b, 2));
  return (
    <Panel title="MAC addresses">
      <p className="font-code text-2xl font-bold">
        <span className="text-accent">{hex.slice(0, 3).join(':')}</span>:<span>{hex.slice(3).join(':')}</span>
      </p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>A MAC address identifies a device on a network: 48 bits, written as 12 hex digits.</li>
        <li>
          <span className="text-accent">The first 6 digits</span> identify the manufacturer; the last 6 are the device’s serial number.
        </li>
        <li>
          In binary the first byte alone is <span className="font-code">{spaced(toBinary(bytes[0] ?? 0, 8))}</span>; the whole address would be 48 bits long.
        </li>
      </ul>
      <button type="button" onClick={() => setSeed(randomSetSeed())} className="rounded-md border border-line px-3 py-1 text-sm">
        Another address
      </button>
    </Panel>
  );
}

function ErrorCodes() {
  const [code, setCode] = useState('E3');
  const value = parseHex(code);
  const valid = value !== null && value <= 0xffff;
  return (
    <Panel title="Error codes">
      <p className="text-sm">Devices often report errors as hex codes, e.g. a printer showing <span className="font-code">E3</span>. Try one:</p>
      <label className="flex items-center gap-2 text-sm">
        Error code
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={4} className="w-20 rounded-md border border-line bg-bg px-2 py-1 font-code" />
      </label>
      {valid ? (
        <p className="font-code text-sm">
          {code} = {value} in denary = {spaced(toBinary(value, code.length * 4))} in binary
        </p>
      ) : (
        <p className="text-sm text-bad">Use 1 to 4 hex digits (0–9, A–F).</p>
      )}
      <p className="text-sm text-muted">A short hex code is quicker to read out, and less likely to be copied wrongly, than a long string of 0s and 1s.</p>
    </Panel>
  );
}

const MESSAGE = 'Hello, 0478! Hex makes memory easy to read.';

function MemoryDump() {
  const [selected, setSelected] = useState(0);
  const bytes = [...MESSAGE].map((ch) => ch.charCodeAt(0));
  const rows = Array.from({ length: Math.ceil(bytes.length / 8) }, (_, r) => bytes.slice(r * 8, r * 8 + 8));
  const sel = bytes[selected] ?? 0;
  return (
    <Panel title="Memory dumps">
      <p className="text-sm">Programmers looking at the contents of memory see it in hex. Click a byte:</p>
      <table className="font-code text-sm">
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              <th scope="row" className="pr-3 font-normal text-muted">
                {toHex(0x1a00 + r * 8, 4)}
              </th>
              {row.map((b, c) => {
                const i = r * 8 + c;
                return (
                  <td key={c} className="px-0.5">
                    <button
                      type="button"
                      onClick={() => setSelected(i)}
                      aria-pressed={selected === i}
                      aria-label={`Address ${toHex(0x1a00 + i, 4)}: ${toHex(b, 2)}`}
                      className="rounded px-1 hover:bg-accent/10 aria-pressed:bg-accent aria-pressed:text-accent-fg"
                    >
                      {toHex(b, 2)}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="font-code text-sm">
        Address {toHex(0x1a00 + selected, 4)}: {toHex(sel, 2)} = {sel} = {spaced(toBinary(sel, 8))} = the character “{String.fromCharCode(sel)}”
      </p>
    </Panel>
  );
}
