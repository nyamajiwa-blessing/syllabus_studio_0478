import {
  colourCount,
  COLOUR_DEPTHS,
  DEPTH_DETAIL,
  downsample,
  fmt,
  hex,
  imageFileSize,
  nearestColour,
  palette,
  reduceDepth,
  scene,
  SCENES,
  type Bitmap,
  type ColourDepth,
  type SceneId,
  type SizeUnit,
} from '@ss/media-engine';
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { BitmapView, SizeWorkingPanel } from './shared';

const RESOLUTIONS = [64, 32, 16, 8, 4] as const;
const GRID_SIZES = [4, 8, 16, 32] as const;
const EDITOR_PX = 384;

function DepthPicker({ depth, onChange }: { depth: ColourDepth; onChange(d: ColourDepth): void }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="font-semibold">Colour depth: {depth} bit{depth === 1 ? '' : 's'}</span>
      <input type="range" min={0} max={COLOUR_DEPTHS.length - 1} value={COLOUR_DEPTHS.indexOf(depth)} onChange={(e) => onChange(COLOUR_DEPTHS[Number(e.target.value)] as ColourDepth)} aria-valuetext={`${depth} bits`} />
      <span className="text-sm text-muted">
        2<sup>{depth}</sup> = {fmt(colourCount(depth))} colours. {DEPTH_DETAIL[depth]}
      </span>
    </label>
  );
}

function Swatches({ depth, selected, onPick }: { depth: ColourDepth; selected?: number; onPick?(c: number): void }) {
  if (depth > 4) return null;
  return (
    <div className="flex flex-wrap gap-1" role={onPick ? 'radiogroup' : undefined} aria-label="Palette">
      {palette(depth).map((c) =>
        onPick ? (
          <button key={c} type="button" role="radio" aria-checked={selected === c} aria-label={hex(c)} title={hex(c)} onClick={() => onPick(c)} className="h-7 w-7 rounded border border-line aria-checked:ring-2 aria-checked:ring-accent" style={{ background: hex(c) }} />
        ) : (
          <span key={c} title={hex(c)} className="h-5 w-5 rounded border border-line" style={{ background: hex(c) }} />
        ),
      )}
    </div>
  );
}

/** A photo at a chosen resolution and colour depth. */
function PhotoLab() {
  const [sceneId, setSceneId] = useState<SceneId>('sunset');
  const [size, setSize] = useState<(typeof RESOLUTIONS)[number]>(64);
  const [depth, setDepth] = useState<ColourDepth>(24);
  const [unit, setUnit] = useState<SizeUnit>('KiB');
  const original = useMemo(() => scene(sceneId, 64), [sceneId]);
  const shown = useMemo(() => reduceDepth(size === 64 ? original : downsample(original, size, size), depth), [original, size, depth]);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 rounded-lg border border-line bg-surface p-4 md:grid-cols-3">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Picture</span>
          <select value={sceneId} onChange={(e) => setSceneId(e.target.value as SceneId)} className="rounded-md border border-line bg-surface px-2 py-1">
            {SCENES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-semibold">
            Resolution: {size} × {size}
          </span>
          <input type="range" min={0} max={RESOLUTIONS.length - 1} value={RESOLUTIONS.indexOf(size)} onChange={(e) => setSize(RESOLUTIONS[Number(e.target.value)] as (typeof RESOLUTIONS)[number])} aria-valuetext={`${size} by ${size} pixels`} />
          <span className="text-sm text-muted">{fmt(size * size)} pixels. Fewer pixels show less detail.</span>
        </label>
        <DepthPicker depth={depth} onChange={setDepth} />
      </div>
      <div className="flex flex-wrap items-start gap-6">
        <figure className="space-y-1">
          <BitmapView image={shown} size={320} label={`The picture at ${size} by ${size} pixels and ${depth}-bit colour`} />
          <figcaption className="text-sm text-muted">
            {size} × {size} pixels, {depth}-bit colour
          </figcaption>
        </figure>
        <figure className="space-y-1">
          <BitmapView image={original} size={128} label="The original picture" />
          <figcaption className="text-sm text-muted">Original: 64 × 64, 24-bit</figcaption>
        </figure>
        <div className="space-y-2">
          <Swatches depth={depth} />
          {depth <= 4 && <p className="max-w-xs text-sm text-muted">Each pixel is changed to the nearest of these {colourCount(depth)} colours.</p>}
        </div>
      </div>
      <SizeWorkingPanel title="File size" working={imageFileSize(size, size, depth, unit)} unit={unit} onUnit={setUnit} />
    </div>
  );
}

function blank(n: number): Bitmap {
  return { width: n, height: n, pixels: Array<number>(n * n).fill(0xffffff) };
}

/** Paint pixels, and see how each colour is stored. */
function PixelEditor() {
  const [image, setImage] = useState<Bitmap>(() => blank(8));
  const [depth, setDepth] = useState<ColourDepth>(2);
  const [colour, setColour] = useState(0x000000);
  const [unit, setUnit] = useState<SizeUnit>('byte');
  const painting = useRef(false);
  // Keyboard cursor: arrow keys move it, Space or Enter paints.
  const [cursor, setCursor] = useState(0);
  const [keyboard, setKeyboard] = useState(false);
  const cell = Math.floor(EDITOR_PX / image.width);

  const changeDepth = (d: ColourDepth) => {
    setDepth(d);
    setImage((img) => reduceDepth(img, d));
    setColour((c) => nearestColour(c, d));
  };

  const paint = (i: number) => {
    if (image.pixels[i] === colour) return;
    setImage((img) => ({ ...img, pixels: img.pixels.map((p, k) => (k === i ? colour : p)) }));
  };

  const paintAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - box.left) / box.width) * image.width);
    const y = Math.floor(((e.clientY - box.top) / box.height) * image.height);
    if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
    setKeyboard(false);
    paint(y * image.width + x);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const w = image.width;
    const c = Math.min(cursor, w * w - 1);
    const moves: Record<string, number> = { ArrowLeft: c % w > 0 ? -1 : 0, ArrowRight: c % w < w - 1 ? 1 : 0, ArrowUp: c >= w ? -w : 0, ArrowDown: c < w * (w - 1) ? w : 0 };
    if (e.key in moves) {
      e.preventDefault();
      setKeyboard(true);
      setCursor(c + (moves[e.key] as number));
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      setKeyboard(true);
      paint(c);
    }
  };
  const at = Math.min(cursor, image.pixels.length - 1);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 rounded-lg border border-line bg-surface p-4 md:grid-cols-3">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Grid size</span>
          <select value={image.width} onChange={(e) => setImage(blank(Number(e.target.value)))} className="rounded-md border border-line bg-surface px-2 py-1">
            {GRID_SIZES.map((n) => (
              <option key={n} value={n}>
                {n} × {n}
              </option>
            ))}
          </select>
          <span className="text-sm text-muted">Changing the size clears the picture.</span>
        </label>
        <DepthPicker depth={depth} onChange={changeDepth} />
        <div className="flex flex-col gap-1">
          <span className="font-semibold">Colour</span>
          {depth <= 4 ? (
            <Swatches depth={depth} selected={colour} onPick={setColour} />
          ) : (
            <input type="color" aria-label="Colour" value={hex(colour)} onChange={(e) => setColour(nearestColour(parseInt(e.target.value.slice(1), 16), depth))} className="h-9 w-20" />
          )}
          <span className="text-sm text-muted">
            Stored as <span className="font-code">{binaryFor(colour, depth)}</span>
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-6">
        <div
          role="application"
          tabIndex={0}
          aria-roledescription="pixel editor"
          aria-label={`Pixel editor, ${image.width} by ${image.height}. Click or drag to paint, or use the arrow keys and press Space to paint.`}
          aria-describedby="pixel-cursor"
          onKeyDown={onKey}
          onFocus={() => setKeyboard(true)}
          onBlur={() => setKeyboard(false)}
          onPointerDown={(e) => {
            painting.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            paintAt(e);
          }}
          onPointerMove={(e) => painting.current && paintAt(e)}
          onPointerUp={() => (painting.current = false)}
          className="grid cursor-crosshair touch-none border border-line"
          style={{ gridTemplateColumns: `repeat(${image.width}, ${cell}px)`, width: cell * image.width }}
        >
          {image.pixels.map((p, i) => (
            <div
              key={i}
              style={{ background: hex(p), height: cell }}
              className={`${image.width <= 16 ? 'border-r border-b border-[var(--line)]' : ''} ${keyboard && i === at ? 'relative z-10 outline-3 outline-offset-[-3px] outline-[var(--focus)]' : ''}`}
            />
          ))}
        </div>
        <p id="pixel-cursor" className="sr-only" aria-live="polite">
          {keyboard ? `Row ${Math.floor(at / image.width) + 1}, column ${(at % image.width) + 1}: ${hex(image.pixels[at] ?? 0)}` : ''}
        </p>
        <div className="space-y-2">
          <button type="button" onClick={() => setImage(blank(image.width))} className="rounded-md border border-line px-3 py-1.5 text-sm">
            Clear
          </button>
          <p className="max-w-xs text-sm text-muted">Lowering the colour depth changes every pixel to the nearest colour that can still be stored. Raising it again doesn’t bring the old colours back.</p>
        </div>
      </div>
      <SizeWorkingPanel title="File size" working={imageFileSize(image.width, image.height, depth, unit)} unit={unit} onUnit={setUnit} />
    </div>
  );
}

/** The binary code for a colour at a depth: its palette index (≤ 4 bits) or its RGB bits. */
function binaryFor(c: number, depth: ColourDepth): string {
  if (depth <= 4) return palette(depth).indexOf(c).toString(2).padStart(depth, '0');
  const split: Record<number, [number, number, number]> = { 8: [3, 3, 2], 16: [5, 6, 5], 24: [8, 8, 8] };
  const [rb, gb, bb] = split[depth] as [number, number, number];
  const part = (v: number, bits: number) => Math.round((v / 255) * (2 ** bits - 1)).toString(2).padStart(bits, '0');
  return `${part((c >> 16) & 255, rb)} ${part((c >> 8) & 255, gb)} ${part(c & 255, bb)}`;
}

/** 1.2.3: resolution and colour depth, with photos and a pixel editor. */
export function ImageTool() {
  const [mode, setMode] = useState<'photo' | 'editor'>('photo');
  return (
    <div className="space-y-4">
      <div className="flex gap-1" role="radiogroup" aria-label="Image tool">
        {(
          [
            ['photo', 'Photo'],
            ['editor', 'Pixel editor'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => setMode(id)} className="rounded-md border border-line px-3 py-1 text-sm aria-checked:border-accent aria-checked:bg-accent/10">
            {label}
          </button>
        ))}
      </div>
      {mode === 'photo' ? <PhotoLab /> : <PixelEditor />}
    </div>
  );
}
