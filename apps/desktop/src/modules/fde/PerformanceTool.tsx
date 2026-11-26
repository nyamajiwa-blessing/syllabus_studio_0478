import { BASELINE, CACHE_OPTIONS_KIB, CLOCK_RANGE, CORE_OPTIONS, estimate, performanceNotes, WORKLOADS, type PerfConfig } from '@ss/cpu-engine';
import { useState } from 'react';

function cacheLabel(kib: number): string {
  return kib >= 1024 ? `${kib / 1024} MiB` : `${kib} KiB`;
}

function seconds(s: number): string {
  return s >= 100 ? `${Math.round(s)} s` : `${s.toFixed(1)} s`;
}

/** 3.1.3: how the number of cores, cache size and clock speed affect performance, and their limits. */
export function PerformanceTool() {
  const [config, setConfig] = useState<PerfConfig>({ ...BASELINE });
  const [workloadId, setWorkloadId] = useState(WORKLOADS[0]?.id ?? '');
  const workload = WORKLOADS.find((w) => w.id === workloadId) ?? WORKLOADS[0];
  if (!workload) return null;
  const set = (patch: Partial<PerfConfig>) => setConfig((c) => ({ ...c, ...patch }));
  const now = estimate(config, workload);
  const notes = performanceNotes(config, workload);
  const rows = WORKLOADS.map((w) => ({ w, before: estimate(BASELINE, w).seconds, after: estimate(config, w).seconds }));
  const longest = Math.max(...rows.flatMap((r) => [r.before, r.after]));

  return (
    <div className="space-y-4">
      <p className="text-muted">
        Start with a single-core 2.0 GHz CPU with 512 KiB of cache. Change the cores, cache and clock speed and see how long each job takes. This is a simplified model: it shows the
        direction and rough size of each effect, not real benchmark results.
      </p>

      <div className="grid gap-4 rounded-lg border border-line bg-surface p-4 md:grid-cols-3">
        <fieldset>
          <legend className="mb-1 font-semibold">Cores</legend>
          <div className="flex gap-1" role="radiogroup" aria-label="Cores">
            {CORE_OPTIONS.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={config.cores === n} onClick={() => set({ cores: n })} className="rounded-md border border-line px-3 py-1 aria-checked:border-accent aria-checked:bg-accent/10">
                {n}
              </button>
            ))}
          </div>
          <p className="mt-1 text-sm text-muted">Each core can carry out its own FDE cycle at the same time as the others.</p>
        </fieldset>
        <div>
          <label htmlFor="cache" className="mb-1 block font-semibold">
            Cache
          </label>
          <select id="cache" value={config.cacheKiB} onChange={(e) => set({ cacheKiB: Number(e.target.value) })} className="rounded-md border border-line bg-surface px-2 py-1">
            {CACHE_OPTIONS_KIB.map((k) => (
              <option key={k} value={k}>
                {cacheLabel(k)}
              </option>
            ))}
          </select>
          <p className="mt-1 text-sm text-muted">Fast memory in the CPU for frequently used data and instructions, so fewer fetches from the slower RAM.</p>
        </div>
        <div>
          <label htmlFor="clock" className="mb-1 block font-semibold">
            Clock speed: {config.clockGHz.toFixed(1)} GHz
          </label>
          <input id="clock" type="range" min={CLOCK_RANGE.min} max={CLOCK_RANGE.max} step={CLOCK_RANGE.step} value={config.clockGHz} onChange={(e) => set({ clockGHz: Number(e.target.value) })} className="w-full" />
          <p className="mt-1 text-sm text-muted">The number of clock pulses per second: 1 GHz is 1 000 000 000 (one billion) pulses each second.</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Job:</span>
        {WORKLOADS.map((w) => (
          <button key={w.id} type="button" aria-pressed={w.id === workload.id} onClick={() => setWorkloadId(w.id)} className="rounded-md border border-line px-3 py-1 text-sm aria-pressed:border-accent aria-pressed:bg-accent/10">
            {w.name}
          </button>
        ))}
        <button type="button" onClick={() => setConfig({ ...BASELINE })} className="ml-auto rounded-md border border-line px-3 py-1 text-sm">
          ↺ Back to the starting CPU
        </button>
      </div>

      <section aria-label="Results" className="space-y-3 rounded-lg border border-line bg-surface p-4">
        <p className="text-sm text-muted">{workload.description}</p>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Time', seconds(now.seconds)],
            ['Compared with the starting CPU', `${(estimate(BASELINE, workload).seconds / now.seconds).toFixed(1)}× faster`],
            ['Memory accesses found in the cache', `${Math.round(now.hitRate * 100)}%`],
            ['Heat produced', `${now.relativeHeat.toFixed(1)}× the starting CPU`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-md bg-surface-2 p-2">
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="text-lg font-bold">{v}</dd>
            </div>
          ))}
        </dl>
        <ul className="list-disc space-y-1 pl-5">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </section>

      <section aria-label="All jobs" className="rounded-lg border border-line bg-surface p-4">
        <h2 className="mb-2 font-semibold">The same CPU on every job</h2>
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.w.id}>
              <div className="mb-0.5 text-sm font-medium">
                {r.w.name} <span className="font-normal text-muted">({Math.round(r.w.parallel * 100)}% of the work can be split across cores)</span>
              </div>
              {[
                ['Starting CPU', r.before, 'bg-[var(--wire-off)]'],
                ['Your CPU', r.after, 'bg-accent'],
              ].map(([label, value, colour]) => (
                <div key={label as string} className="flex items-center gap-2 text-sm">
                  <span className="w-24 shrink-0 text-muted">{label}</span>
                  <div className="h-4 min-w-0 flex-1">
                    <div className={`h-4 rounded ${colour as string}`} style={{ width: `${Math.max(1, ((value as number) / longest) * 100)}%` }} />
                  </div>
                  <span className="w-16 shrink-0 text-right font-code">{seconds(value as number)}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
