import {
  assemble,
  createCpu,
  formatWord,
  INSTRUCTION_SET,
  liveQuiz,
  MEMORY_SIZE,
  microStep,
  provideInput,
  SAMPLE_PROGRAMS,
  stageOf,
  stepInstruction,
  type AssemblyError,
  type CpuState,
  type LiveQuiz,
  type MicroEvent,
  type Program,
  type Stage,
} from '@ss/cpu-engine';
import { useEffect, useState } from 'react';
import { useApp } from '../../shared/app-store';
import { recordAttempt } from '../../shared/attempts';
import { SyllabusBadge } from '../../shared/SyllabusBadge';
import { CpuDiagram } from './CpuDiagram';

interface LogEntry {
  n: number;
  stage: Stage;
  text: string;
}

interface Sim {
  program: Program;
  cpu: CpuState;
  event: MicroEvent | null;
  /** Micro-steps taken: keys the animation and seeds the quiz. */
  steps: number;
  log: LogEntry[];
  /** Micro-steps since the last quiz question. */
  sinceQuiz: number;
}

const SPEEDS = {
  slow: { label: 'Slow', ms: 1500, unit: 'micro' },
  normal: { label: 'Normal', ms: 750, unit: 'micro' },
  fast: { label: 'Fast (whole instructions)', ms: 250, unit: 'instruction' },
} as const;
type Speed = keyof typeof SPEEDS;

const STAGE_LABEL: Record<Stage, string> = { fetch: 'Fetch', decode: 'Decode', execute: 'Execute' };
const STAGE_CLASS: Record<Stage, string> = { fetch: 'bg-accent/15 text-accent', decode: 'bg-paper1/15 text-paper1', execute: 'bg-paper2/15 text-paper2' };
/** The time, for event handlers (kept outside the component so render stays pure). */
const now = () => Date.now();
const QUIZ_EVERY = 3;
const LOG_LIMIT = 80;

function loaded(program: Program): Sim {
  return { program, cpu: createCpu(program), event: null, steps: 0, log: [], sinceQuiz: 0 };
}

function apply(sim: Sim, cpu: CpuState, events: MicroEvent[]): Sim {
  if (events.length === 0) return { ...sim, cpu };
  const log = [...events.map((e, i) => ({ n: sim.steps + i + 1, stage: e.stage, text: e.text })).reverse(), ...sim.log].slice(0, LOG_LIMIT);
  return { ...sim, cpu, event: events.at(-1) ?? null, steps: sim.steps + events.length, log, sinceQuiz: sim.sinceQuiz + events.length };
}

function firstProgram(): Program {
  const r = assemble(SAMPLE_PROGRAMS[0]?.source ?? 'HLT');
  if (!r.ok) throw new Error('Sample program does not assemble');
  return r.program;
}

/** 3.1.2: the FDE cycle, one micro-step at a time, on a Von Neumann teaching CPU. */
export function CpuSimulator() {
  const profileId = useApp((s) => s.activeProfileId);
  const [sampleId, setSampleId] = useState(SAMPLE_PROGRAMS[0]?.id ?? '');
  const [source, setSource] = useState(SAMPLE_PROGRAMS[0]?.source ?? '');
  const [assembledSource, setAssembledSource] = useState(source);
  const [errors, setErrors] = useState<AssemblyError[]>([]);
  const [sim, setSim] = useState<Sim>(() => loaded(firstProgram()));
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState<Speed>('normal');
  const [quizOn, setQuizOn] = useState(false);
  const [quiz, setQuiz] = useState<{ q: LiveQuiz; chosen: string | null; seed: number; startedAt: number } | null>(null);
  const [inputText, setInputText] = useState('');
  const [quizBase] = useState(() => now() % 100000);

  const { cpu } = sim;
  const stale = source !== assembledSource;
  const sample = SAMPLE_PROGRAMS.find((s) => s.id === sampleId);

  const load = (text: string) => {
    const r = assemble(text);
    setRunning(false);
    setQuiz(null);
    setAssembledSource(text);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setErrors([]);
    setSim(loaded(r.program));
  };

  const doMicro = (current: Sim, allowQuiz: boolean): void => {
    if (allowQuiz && quizOn && current.sinceQuiz >= QUIZ_EVERY) {
      const seed = quizBase + current.steps;
      const q = liveQuiz(current.cpu, seed);
      if (q) {
        setRunning(false);
        setQuiz({ q, chosen: null, seed, startedAt: now() });
        return;
      }
    }
    const r = microStep(current.cpu);
    setSim(apply(current, r.state, r.event ? [r.event] : []));
  };

  const doInstruction = (current: Sim) => {
    const r = stepInstruction(current.cpu);
    setSim(apply(current, r.state, r.events));
  };

  // Run: one step per tick. Pauses by itself for input and quiz questions, and stops at the end.
  useEffect(() => {
    if (!running || quiz || cpu.status !== 'ready') return;
    const s = SPEEDS[speed];
    const t = window.setTimeout(() => (s.unit === 'micro' ? doMicro(sim, true) : doInstruction(sim)), s.ms);
    return () => window.clearTimeout(t);
    // doMicro/doInstruction only read `sim`, `quizOn` and `quizBase`, which are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, quiz, cpu.status, speed, sim, quizOn, quizBase]);

  const answerQuiz = (option: string) => {
    if (!quiz || quiz.chosen) return;
    setQuiz({ ...quiz, chosen: option });
    void recordAttempt({
      profileId,
      moduleId: 'fde',
      syllabusRef: '3.1.2',
      mode: 'explore',
      itemId: `live-quiz:${quiz.q.id}`,
      seed: quiz.seed,
      score: option === quiz.q.answer ? 1 : 0,
      maxScore: 1,
      durationMs: now() - quiz.startedAt,
    });
  };

  const continueAfterQuiz = () => {
    setQuiz(null);
    doMicro({ ...sim, sinceQuiz: 0 }, false);
  };

  const submitInput = () => {
    const n = Number(inputText.trim());
    if (!/^[+-]?\d+$/.test(inputText.trim())) return;
    setInputText('');
    const cpuWithInput = provideInput(cpu, n);
    const r = microStep(cpuWithInput);
    setSim(apply({ ...sim, cpu: cpuWithInput }, r.state, r.event ? [r.event] : []));
  };

  const nextStage = stageOf(cpu.next);
  const blocked = stale || errors.length > 0;
  const canStep = cpu.status === 'ready' && !quiz && !blocked;
  const ended = cpu.status === 'halted' || cpu.status === 'error';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!canStep} onClick={() => doMicro(sim, true)} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg disabled:opacity-40">
          Micro-step
        </button>
        <button type="button" disabled={!canStep} onClick={() => doInstruction(sim)} className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium disabled:opacity-40">
          Whole instruction
        </button>
        <button
          type="button"
          disabled={ended || blocked || !!quiz}
          onClick={() => setRunning((r) => !r)}
          className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium disabled:opacity-40"
        >
          {running && !ended ? '❚❚ Pause' : '▶ Run'}
        </button>
        <label className="flex items-center gap-1.5 text-sm">
          Speed
          <select value={speed} onChange={(e) => setSpeed(e.target.value as Speed)} className="rounded-md border border-line bg-surface px-2 py-1">
            {(Object.keys(SPEEDS) as Speed[]).map((s) => (
              <option key={s} value={s}>
                {SPEEDS[s].label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => load(assembledSource)} className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium">
          ↺ Reset
        </button>
        <label className="ml-auto flex items-center gap-2 text-sm">
          <input type="checkbox" checked={quizOn} onChange={(e) => setQuizOn(e.target.checked)} />
          Quiz me as it runs
        </label>
      </div>

      <div className="rounded-lg border border-line bg-surface p-3">
        <CpuDiagram state={cpu} event={sim.event} eventKey={sim.steps} />
      </div>

      <div role="status" aria-live="polite" className="min-h-14 rounded-lg border border-line bg-surface p-3">
        {sim.event ? (
          <p className="text-lg">
            <span className={`mr-2 rounded px-2 py-0.5 text-sm font-semibold ${STAGE_CLASS[sim.event.stage]}`}>{STAGE_LABEL[sim.event.stage]}</span>
            {sim.event.text}
          </p>
        ) : (
          <p className="text-muted">Press Micro-step to start the fetch stage of the first instruction. The PC holds 0, the address of the first instruction.</p>
        )}
        {cpu.status === 'ready' && sim.event && (nextStage !== sim.event.stage || cpu.next === 'F1') && <p className="mt-1 text-sm text-muted">Next: {STAGE_LABEL[nextStage].toLowerCase()} stage{cpu.next === 'F1' ? ` of the next instruction (address ${cpu.PC})` : ''}.</p>}
        {cpu.status === 'halted' && <p className="mt-1 font-semibold text-good">The program has finished. Instructions carried out: {cpu.instructions}.</p>}
        {cpu.status === 'error' && <p className="mt-1 font-semibold text-bad">{cpu.error}</p>}
        {stale && <p className="mt-1 text-warn">The program has changed. Press “Assemble and load” to put it in memory.</p>}
      </div>

      {cpu.status === 'waiting-input' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitInput();
          }}
          className="flex flex-wrap items-center gap-2 rounded-lg border-2 border-accent bg-surface p-3"
        >
          <label htmlFor="cpu-input" className="font-medium">
            INP: the program is waiting for input. Enter a whole number:
          </label>
          <input id="cpu-input" value={inputText} onChange={(e) => setInputText(e.target.value)} autoFocus autoComplete="off" className="w-28 rounded-md border border-line bg-bg px-2 py-1 font-code text-lg" />
          <button type="submit" className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg">
            Enter
          </button>
          {sample && sample.inputs.length > 0 && <span className="text-sm text-muted">Try {sample.inputs.join(', then ')}.</span>}
        </form>
      )}

      {quiz && (
        <section aria-label="Quiz" className="rounded-lg border-2 border-paper1 bg-surface p-4">
          <p className="mb-2 text-lg font-semibold">{quiz.q.question}</p>
          <div className="flex flex-col gap-1.5">
            {quiz.q.options.map((o) => {
              const shown = quiz.chosen !== null;
              const tint = shown && o === quiz.q.answer ? 'border-good bg-good/10' : shown && o === quiz.chosen ? 'border-bad bg-bad/10' : 'border-line';
              return (
                <button key={o} type="button" disabled={shown} onClick={() => answerQuiz(o)} className={`rounded-md border px-3 py-1.5 text-left ${tint} enabled:hover:border-accent`}>
                  {o}
                </button>
              );
            })}
          </div>
          {quiz.chosen !== null && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p role="status" className={quiz.chosen === quiz.q.answer ? 'text-good' : 'text-bad'}>
                {quiz.chosen === quiz.q.answer ? '✓ Correct. ' : '✗ Not quite. '}
                <span className="text-fg">{quiz.q.explanation}</span>
              </p>
              <button type="button" autoFocus onClick={continueAfterQuiz} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg">
                Continue
              </button>
            </div>
          )}
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label="Program" className="space-y-2 rounded-lg border border-line bg-surface p-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">Program</h2>
            <label className="ml-auto flex items-center gap-1.5 text-sm">
              Sample
              <select
                value={sampleId}
                onChange={(e) => {
                  const s = SAMPLE_PROGRAMS.find((p) => p.id === e.target.value);
                  if (!s) return;
                  setSampleId(s.id);
                  setSource(s.source);
                  load(s.source);
                }}
                className="rounded-md border border-line bg-surface px-2 py-1"
              >
                {SAMPLE_PROGRAMS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {sample && <p className="text-sm text-muted">{sample.description}</p>}
          <textarea
            aria-label="Program source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            rows={12}
            spellCheck={false}
            autoComplete="off"
            className="w-full rounded-md border border-line bg-bg px-3 py-2 font-code text-base leading-snug"
          />
          <button type="button" onClick={() => load(source)} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${stale ? 'bg-accent text-accent-fg' : 'border border-line'}`}>
            Assemble and load
          </button>
          {errors.length > 0 && (
            <ul className="space-y-1 text-sm text-bad">
              {errors.map((e, i) => (
                <li key={i}>
                  Line {e.line}: {e.message}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Memory" className="space-y-2 rounded-lg border border-line bg-surface p-3">
          <h2 className="font-semibold">
            Memory <span className="text-sm font-normal text-muted">({MEMORY_SIZE} locations: instructions and data are stored together)</span>
          </h2>
          <div className="grid grid-cols-4 gap-1 sm:grid-cols-8">
            {cpu.memory.map((w, a) => {
              const isPc = cpu.PC === a && cpu.status !== 'halted';
              const isAddr = sim.event?.memoryAddress === a;
              return (
                <div
                  key={a}
                  title={`Address ${a}: ${w}`}
                  className={`rounded border px-1 py-0.5 text-center ${isAddr ? 'border-accent bg-[var(--run-current)]' : 'border-line'} ${isPc ? 'ring-2 ring-accent' : ''}`}
                >
                  <div className="text-[11px] text-muted">
                    {a}
                    {isPc ? ' ← PC' : ''}
                  </div>
                  <div className={`font-code text-sm font-bold ${cpu.kinds[a] === 'code' ? '' : 'text-paper2'}`}>{formatWord(w, cpu.kinds[a])}</div>
                </div>
              );
            })}
          </div>
          <p className="text-sm">
            <span className="font-medium">Output:</span> <span className="font-code">{cpu.outputs.length ? cpu.outputs.join(', ') : '—'}</span>
          </p>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label="Steps so far" className="rounded-lg border border-line bg-surface p-3">
          <h2 className="mb-2 font-semibold">Steps so far</h2>
          {sim.log.length === 0 ? (
            <p className="text-sm text-muted">Each micro-step is listed here, newest first.</p>
          ) : (
            <ol className="max-h-64 space-y-1 overflow-y-auto text-sm">
              {sim.log.map((l) => (
                <li key={l.n} className="flex gap-2">
                  <span className={`h-fit shrink-0 rounded px-1.5 text-xs font-semibold ${STAGE_CLASS[l.stage]}`}>{STAGE_LABEL[l.stage]}</span>
                  <span>{l.text}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-label="Instruction set" className="rounded-lg border border-line bg-surface p-3">
          <h2 className="mb-1 flex items-center gap-2 font-semibold">
            This CPU’s instruction set <SyllabusBadge refs={['3.1.4']} />
          </h2>
          <p className="mb-2 text-sm text-muted">Every CPU has an instruction set: the list of machine code instructions it can process. These particular instructions are made up for this simulator and are not examined.</p>
          <table className="w-full text-sm">
            <tbody>
              {INSTRUCTION_SET.map((i) => (
                <tr key={i.mnemonic} className="border-t border-line">
                  <td className="py-0.5 pr-3 font-code font-bold">{i.mnemonic}</td>
                  <td className="py-0.5">{i.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-sm text-muted">Each instruction is stored as a number: opcode × 100 + address. For example LDA 20 is stored as 120.</p>
        </section>
      </div>
    </div>
  );
}
