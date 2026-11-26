import { findSource, fmt, levels, render, SAMPLE_RATES, sampleAndHold, sampleSound, SOUND_SOURCES, soundFileSize, type SizeUnit, type SoundSourceId } from '@ss/media-engine';
import { useState } from 'react';
import { playSamples, SizeWorkingPanel } from './shared';

const W = 720;
const H = 240;
const PAD = 12;
const PLAY_SECONDS = 2;

/** 1.2.2: sampling a sound wave, quantising each sample, and hearing the result. */
export function SoundTool() {
  const [sourceId, setSourceId] = useState<SoundSourceId>('sine');
  const [rateIndex, setRateIndex] = useState(3);
  const [bits, setBits] = useState(3);
  const [seconds, setSeconds] = useState(10);
  const [unit, setUnit] = useState<SizeUnit>('KiB');
  const source = findSource(sourceId);
  const rate = SAMPLE_RATES[rateIndex] as number;
  const window = source.window;

  const x = (t: number) => PAD + (t / window) * (W - 2 * PAD);
  const y = (v: number) => H / 2 - v * (H / 2 - PAD);

  const curve: string[] = [];
  for (let i = 0; i <= 400; i++) {
    const t = (i / 400) * window;
    curve.push(`${i === 0 ? 'M' : 'L'}${x(t).toFixed(1)},${y(source.at(t)).toFixed(1)}`);
  }
  const samples = sampleSound(source.at, rate, bits, window);
  const stepped = samples.map((s, i) => `${i === 0 ? 'M' : 'L'}${x(s.t).toFixed(1)},${y(s.value).toFixed(1)} H${Math.min(x(window), x(s.t + 1 / rate)).toFixed(1)}`).join(' ');
  const levelCount = levels(bits);
  const showLevels = bits <= 5;
  const working = soundFileSize(rate, bits, seconds, unit);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 rounded-lg border border-line bg-surface p-4 md:grid-cols-3">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Sound</span>
          <select value={sourceId} onChange={(e) => setSourceId(e.target.value as SoundSourceId)} className="rounded-md border border-line bg-surface px-2 py-1">
            {SOUND_SOURCES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <span className="text-sm text-muted">{source.description}</span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Sample rate: {fmt(rate)} Hz</span>
          <input type="range" min={0} max={SAMPLE_RATES.length - 1} value={rateIndex} onChange={(e) => setRateIndex(Number(e.target.value))} aria-valuetext={`${rate} Hz`} />
          <span className="text-sm text-muted">{fmt(rate)} samples are taken every second.</span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Sample resolution: {bits} bit{bits === 1 ? '' : 's'}</span>
          <input type="range" min={1} max={16} value={bits} onChange={(e) => setBits(Number(e.target.value))} aria-valuetext={`${bits} bits`} />
          <span className="text-sm text-muted">
            Each sample is stored in {bits} bit{bits === 1 ? '' : 's'}, so it can be one of 2<sup>{bits}</sup> = {fmt(levelCount)} values.
          </span>
        </label>
      </div>

      <figure className="rounded-lg border border-line bg-surface p-3">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full max-w-4xl" role="img" aria-label={`The wave over ${fmt(window * 1000, 1)} milliseconds, with ${samples.length} samples at ${levelCount} levels.`}>
          {showLevels &&
            Array.from({ length: levelCount }, (_, i) => {
              const v = (i / (levelCount - 1)) * 2 - 1;
              return <line key={i} x1={PAD} x2={W - PAD} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeDasharray="2 4" />;
            })}
          <line x1={PAD} x2={W - PAD} y1={H / 2} y2={H / 2} stroke="var(--muted)" strokeWidth={1} />
          <path d={curve.join(' ')} fill="none" stroke="var(--muted)" strokeWidth={2} />
          <path d={stepped} fill="none" stroke="var(--wire-on)" strokeWidth={2.5} />
          {samples.length <= 200 &&
            samples.map((s, i) => (
              <g key={i}>
                <line x1={x(s.t)} x2={x(s.t)} y1={y(s.original)} y2={y(s.value)} stroke="var(--bad)" strokeWidth={1} />
                <circle cx={x(s.t)} cy={y(s.value)} r={3.5} fill="var(--accent)" />
              </g>
            ))}
        </svg>
        <figcaption className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
          <span>
            <span className="mr-1 inline-block h-0.5 w-5 align-middle bg-[var(--muted)]" /> original wave
          </span>
          <span>
            <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle bg-accent" /> samples, rounded to the nearest level{showLevels ? ' (dashed lines)' : ''}
          </span>
          <span>
            <span className="mr-1 inline-block h-0.5 w-5 align-middle bg-[var(--wire-on)]" /> sound rebuilt from the samples
          </span>
          <span>
            Showing {fmt(window * 1000, 1)} ms: {samples.length} samples.
          </span>
        </figcaption>
      </figure>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void playSamples((out) => render(source.at, PLAY_SECONDS, out))} className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium">
          ▶ Play the original
        </button>
        <button type="button" onClick={() => void playSamples((out) => sampleAndHold(source.at, rate, bits, PLAY_SECONDS, out))} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg">
          ▶ Play the sampled sound
        </button>
        <span className="text-sm text-muted">Try a low sample rate or a 1- or 2-bit resolution: the rebuilt sound is less like the original.</span>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Length of the recording (seconds)</span>
          <input type="number" min={1} max={3600} value={seconds} onChange={(e) => setSeconds(Math.max(1, Math.min(3600, Math.round(Number(e.target.value) || 1))))} className="w-28 rounded-md border border-line bg-bg px-2 py-1 font-code" />
        </label>
      </div>
      <SizeWorkingPanel title="File size" working={working} unit={unit} onUnit={setUnit} />
      <p className="text-sm text-muted">A higher sample rate or sample resolution records the sound more accurately, but makes the file larger.</p>
    </div>
  );
}
