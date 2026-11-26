import { readableSize, type SizeUnit, type SizeWorking } from '@ss/media-engine';
import { useEffect, useRef } from 'react';
import type { Bitmap } from '@ss/media-engine';

export const UNIT_CHOICES: SizeUnit[] = ['byte', 'KiB', 'MiB'];

/** File size working: the multiplication, then each division (÷ 8, ÷ 1024 …), with a unit picker. */
export function SizeWorkingPanel({ title, working, unit, onUnit }: { title: string; working: SizeWorking; unit: SizeUnit; onUnit(u: SizeUnit): void }) {
  return (
    <section aria-label={title} className="space-y-2 rounded-lg border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{title}</h3>
        <span className="rounded bg-surface-2 px-2 py-0.5 font-code text-sm">{readableSize(working.bits)}</span>
        <label className="ml-auto flex items-center gap-1.5 text-sm">
          Show in
          <select value={unit} onChange={(e) => onUnit(e.target.value as SizeUnit)} className="rounded-md border border-line bg-surface px-2 py-1">
            {UNIT_CHOICES.map((u) => (
              <option key={u} value={u}>
                {u === 'byte' ? 'bytes' : u}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ol className="space-y-0.5 font-code text-sm">
        <li>{working.multiply}</li>
        {working.conversion.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <p className="text-xs text-muted">1 byte = 8 bits. 1 KiB = 1024 bytes. 1 MiB = 1024 KiB.</p>
    </section>
  );
}

let context: AudioContext | null = null;
let playing: AudioBufferSourceNode | null = null;

/** The device's output rate (falls back to 48 kHz before audio has started). */
export function outputRate(): number {
  return context?.sampleRate ?? 48000;
}

/** Play mono samples (−1 to 1) made at the device's output rate. Stops anything already playing. */
export async function playSamples(make: (rate: number) => Float32Array): Promise<void> {
  context ??= new AudioContext();
  if (context.state === 'suspended') await context.resume();
  playing?.stop();
  const data = make(context.sampleRate);
  const buffer = context.createBuffer(1, data.length, context.sampleRate);
  buffer.getChannelData(0).set(data);
  const source = context.createBufferSource();
  const gain = context.createGain();
  gain.gain.value = 0.25;
  source.buffer = buffer;
  source.connect(gain).connect(context.destination);
  source.start();
  playing = source;
}

/** A bitmap drawn pixel-for-pixel and scaled up without smoothing. */
export function BitmapView({ image, size = 256, label }: { image: Bitmap; size?: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const data = ctx.createImageData(image.width, image.height);
    image.pixels.forEach((c, i) => {
      data.data[i * 4] = (c >> 16) & 255;
      data.data[i * 4 + 1] = (c >> 8) & 255;
      data.data[i * 4 + 2] = c & 255;
      data.data[i * 4 + 3] = 255;
    });
    ctx.putImageData(data, 0, 0);
  }, [image]);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      width={image.width}
      height={image.height}
      style={{ width: size, height: (size * image.height) / image.width, imageRendering: 'pixelated' }}
      className="rounded border border-line"
    />
  );
}
