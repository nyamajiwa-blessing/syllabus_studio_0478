import {
  COLOUR_DEPTHS,
  decodeText,
  downsample,
  encodeRuns,
  encodeText,
  findSource,
  fmt,
  imageFileSize,
  readableSize,
  reduceDepth,
  render,
  rleSizes,
  sampleAndHold,
  scene,
  soundFileSize,
  upscale,
  type Bitmap,
  type ColourDepth,
} from '@ss/media-engine';
import { useMemo, useState } from 'react';
import { SyllabusBadge } from '../../shared/SyllabusBadge';
import { BitmapView, playSamples } from './shared';

const ORIGINAL_SIZE = 64;

function percentSmaller(before: number, after: number): string {
  return `${fmt(100 - (after / before) * 100, 1)}% smaller`;
}

/** Lossy compression of an image: each step permanently throws data away. */
function LossyImage() {
  const original = useMemo(() => scene('fruit', ORIGINAL_SIZE), []);
  const [image, setImage] = useState<Bitmap>(original);
  const [depth, setDepth] = useState<ColourDepth>(24);
  const [steps, setSteps] = useState<string[]>([]);
  const [restored, setRestored] = useState<Bitmap | null>(null);
  const before = imageFileSize(ORIGINAL_SIZE, ORIGINAL_SIZE, 24, 'KiB').bits;
  const after = imageFileSize(image.width, image.height, depth, 'KiB').bits;
  const lowerDepth = COLOUR_DEPTHS[COLOUR_DEPTHS.indexOf(depth) - 1];

  const halve = () => {
    setImage((img) => reduceDepth(downsample(img, img.width / 2, img.height / 2), depth));
    setSteps((s) => [...s, `Resolution halved to ${image.width / 2} × ${image.height / 2}`]);
    setRestored(null);
  };
  const reduce = () => {
    if (!lowerDepth) return;
    setDepth(lowerDepth);
    setImage((img) => reduceDepth(img, lowerDepth));
    setSteps((s) => [...s, `Colour depth reduced to ${lowerDepth} bits`]);
    setRestored(null);
  };
  const tryUndo = () => setRestored(upscale(image, ORIGINAL_SIZE, ORIGINAL_SIZE));
  const startAgain = () => {
    setImage(original);
    setDepth(24);
    setSteps([]);
    setRestored(null);
  };

  return (
    <section aria-label="Lossy compression of an image" className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <h3 className="flex items-center gap-2 font-semibold">
        Lossy compression: an image <SyllabusBadge refs={['1.3.4']} />
      </h3>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={image.width <= 4} onClick={halve} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg disabled:opacity-40">
          Halve the resolution
        </button>
        <button type="button" disabled={!lowerDepth} onClick={reduce} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg disabled:opacity-40">
          Reduce the colour depth{lowerDepth ? ` to ${lowerDepth} bits` : ''}
        </button>
        <button type="button" disabled={steps.length === 0} onClick={tryUndo} className="rounded-md border border-line px-3 py-1.5 text-sm font-medium disabled:opacity-40">
          ↶ Get the original back
        </button>
      </div>
      <div className="flex flex-wrap items-start gap-6">
        <figure className="space-y-1">
          <BitmapView image={original} size={192} label="The original image" />
          <figcaption className="text-sm">
            Original: 64 × 64, 24-bit · <span className="font-code">{readableSize(before)}</span>
          </figcaption>
        </figure>
        <figure className="space-y-1">
          <BitmapView image={image} size={192} label={`The compressed image, ${image.width} by ${image.height}, ${depth}-bit`} />
          <figcaption className="text-sm">
            Compressed: {image.width} × {image.height}, {depth}-bit · <span className="font-code">{readableSize(after)}</span>
            {steps.length > 0 && <span className="text-good"> ({percentSmaller(before, after)})</span>}
          </figcaption>
        </figure>
        {restored && (
          <figure className="space-y-1">
            <BitmapView image={restored} size={192} label="The compressed image scaled back up: the detail has gone" />
            <figcaption className="text-sm">Scaled back up to 64 × 64</figcaption>
          </figure>
        )}
      </div>
      {steps.length > 0 && <p className="text-sm text-muted">Done so far: {steps.join(' → ')}.</p>}
      {restored && (
        <div role="status" className="rounded-md border-2 border-bad bg-bad/10 p-3">
          <p className="font-semibold">The original can’t be recovered.</p>
          <p>
            Lossy compression permanently removes data. Making the image bigger again only repeats the pixels that are left, and the colours that were merged can’t be separated again. The
            compressed file doesn’t contain the missing detail.
          </p>
          <button type="button" onClick={startAgain} className="mt-2 rounded-md border border-line bg-surface px-3 py-1.5 text-sm">
            Start again from a copy of the original
          </button>
        </div>
      )}
    </section>
  );
}

const SOUND_RATES = [44100, 22050, 11025, 8000, 4000];
const SOUND_BITS = [16, 8, 4];
const TUNE_SECONDS = 2;

/** Lossy compression of a sound: lower sample rate and resolution. */
function LossySound() {
  const tune = findSource('melody');
  const [rate, setRate] = useState(44100);
  const [bits, setBits] = useState(16);
  const before = soundFileSize(44100, 16, TUNE_SECONDS, 'KiB').bits;
  const after = soundFileSize(rate, bits, TUNE_SECONDS, 'KiB').bits;
  return (
    <section aria-label="Lossy compression of a sound" className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <h3 className="flex items-center gap-2 font-semibold">
        Lossy compression: a sound <SyllabusBadge refs={['1.3.4']} />
      </h3>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-1.5 text-sm">
          Sample rate
          <select value={rate} onChange={(e) => setRate(Number(e.target.value))} className="rounded-md border border-line bg-surface px-2 py-1">
            {SOUND_RATES.map((r) => (
              <option key={r} value={r}>
                {fmt(r)} Hz
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-sm">
          Sample resolution
          <select value={bits} onChange={(e) => setBits(Number(e.target.value))} className="rounded-md border border-line bg-surface px-2 py-1">
            {SOUND_BITS.map((b) => (
              <option key={b} value={b}>
                {b} bits
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => void playSamples((out) => render(tune.at, TUNE_SECONDS, out))} className="rounded-md border border-line px-3 py-1.5 text-sm font-medium">
          ▶ Original
        </button>
        <button type="button" onClick={() => void playSamples((out) => sampleAndHold(tune.at, rate, bits, TUNE_SECONDS, out))} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg">
          ▶ Compressed
        </button>
      </div>
      <p className="text-sm">
        A {TUNE_SECONDS}-second tune: <span className="font-code">{readableSize(before)}</span> at 44,100 Hz and 16 bits → <span className="font-code">{readableSize(after)}</span>
        {after < before && <span className="text-good"> ({percentSmaller(before, after)})</span>}. The samples that are left out can never be put back.
      </p>
    </section>
  );
}

function SizeLine({ s, unitName }: { s: ReturnType<typeof rleSizes>; unitName: string }) {
  return (
    <p className="text-sm">
      Before: {s.original} {unitName}
      {s.original === 1 ? '' : 's'} × 1 byte = <span className="font-code">{s.original} bytes</span>. After: {s.runs} run{s.runs === 1 ? '' : 's'} × 2 bytes ={' '}
      <span className="font-code">{s.encoded} bytes</span>.{' '}
      {s.larger ? <span className="font-semibold text-bad">RLE made it larger: there aren’t enough repeated values.</span> : <span className="text-good">{percentSmaller(s.original, s.encoded)}.</span>}
    </p>
  );
}

/** Lossless: run-length encoding of text and of a picture. */
function RunLength() {
  const [text, setText] = useState('AAAABBBCCDDDDDDAA');
  const encoded = encodeText(text);
  const runs = encodeRuns([...text]);
  const textSizes = rleSizes(text.length, runs.length);
  const [cells, setCells] = useState<boolean[]>(() => Array.from({ length: 128 }, (_, i) => Math.floor(i / 16) >= 3 && Math.floor(i / 16) <= 4));
  const pixelRuns = encodeRuns(cells);
  const pixelSizes = rleSizes(cells.length, pixelRuns.length);


  return (
    <section aria-label="Lossless compression: run-length encoding" className="space-y-4 rounded-lg border border-line bg-surface p-4">
      <h3 className="flex items-center gap-2 font-semibold">
        Lossless compression: run-length encoding (RLE) <SyllabusBadge refs={['1.3.4']} />
      </h3>
      <p className="text-sm text-muted">RLE stores each run of repeated values once, with a count of how many times it repeats. Decoding gives back exactly the original data.</p>
      <div className="space-y-2">
        <label htmlFor="rle-text" className="font-medium">
          Text
        </label>
        <input id="rle-text" value={text} maxLength={60} onChange={(e) => setText(e.target.value.replace(/\d/g, ''))} autoComplete="off" spellCheck={false} className="w-full max-w-xl rounded-md border border-line bg-bg px-3 py-1.5 font-code text-lg" />
        <p className="flex flex-wrap items-center gap-1 text-sm">
          Runs:
          {runs.map((r, i) => (
            <span key={i} className="rounded bg-surface-2 px-1.5 font-code">
              {r.count}×{r.value === ' ' ? '␣' : r.value}
            </span>
          ))}
        </p>
        <p>
          Encoded: <span className="font-code text-lg font-bold">{encoded || '—'}</span>
          {text && decodeText(encoded) === text && <span className="ml-2 text-sm text-good">✓ Decodes back to exactly the same text</span>}
        </p>
        {text && <SizeLine s={textSizes} unitName="character" />}
      </div>
      <div className="space-y-2">
        <p className="font-medium">A 16 × 8 picture (click to change pixels; read left to right, top to bottom)</p>
        <div className="grid w-fit border border-line" style={{ gridTemplateColumns: 'repeat(16, 22px)' }}>
          {cells.map((on, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Pixel ${i + 1}: ${on ? 'blue' : 'white'}`}
              aria-pressed={on}
              onClick={() => setCells((c) => c.map((v, k) => (k === i ? !v : v)))}
              className="h-[22px] border-r border-b border-[var(--line)]"
              style={{ background: on ? '#1f5fbf' : '#ffffff' }}
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setCells(Array<boolean>(128).fill(false))} className="rounded-md border border-line px-3 py-1 text-sm">
            All white
          </button>
          <button type="button" onClick={() => setCells(Array.from({ length: 128 }, (_, i) => (i + Math.floor(i / 16)) % 2 === 0))} className="rounded-md border border-line px-3 py-1 text-sm">
            Checkerboard
          </button>
        </div>
        <p className="text-sm">
          Runs: <span className="font-code">{pixelRuns.slice(0, 12).map((r) => `${r.count} ${r.value ? 'blue' : 'white'}`).join(', ')}</span>
          {pixelRuns.length > 12 && <span className="text-muted"> … and {pixelRuns.length - 12} more</span>}
        </p>
        <SizeLine s={pixelSizes} unitName="pixel" />
      </div>
    </section>
  );
}

/** 1.3.4: lossy and lossless compression. */
export function CompressionTool() {
  return (
    <div className="space-y-4">
      <p className="text-muted">
        Compression makes files smaller, so they use less storage space and are quicker to send over a network. <strong className="text-fg">Lossy</strong> compression permanently removes data;{' '}
        <strong className="text-fg">lossless</strong> compression keeps all of it.
      </p>
      <LossyImage />
      <LossySound />
      <RunLength />
    </div>
  );
}
