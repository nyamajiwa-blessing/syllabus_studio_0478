# SyllabusStudio-0478 — Implementation Plan

**Product:** Desktop app (Tauri 2) with nine interactive learning tools for Cambridge IGCSE Computer Science 0478 (syllabus for 2026–2028 exams, version 6)
**Targets:** Windows 10/11 (x64) and Linux (x64; Ubuntu 22.04+ / Debian 12+ and derivatives)
**App name:** SyllabusStudio-0478
**Status:** Draft v1.1 — 26 Nov 2026 (all decisions in §11 recorded)

---

## 1. Goals and scope

### 1.1 Goals
1. Give learners hands-on, auto-marked practice for the 0478 learning outcomes that a textbook alone doesn't teach well.
2. Match the syllabus exactly: Cambridge pseudocode conventions (section 4), logic gate symbols, 1024-based units, only the SQL keywords the syllabus lists, and its wording for test data.
3. Work fully offline on modest school-lab PCs, with no accounts, no internet and no admin rights needed to run.
4. Keep every "engine" (interpreter, logic evaluator, SQL subset, etc.) as a pure, UI-independent TypeScript package, so it can be tested on its own and reused later (e.g. in a web version or the school LMS).

### 1.2 The nine modules (v1 scope)

| # | Module | Syllabus coverage |
|---|--------|-------------------|
| M1 | **Pseudocode Interpreter** | 7.2(c), 7.3, 7.4, 7.9, all of 8.1, 8.2, 8.3 |
| M2 | **Trace Table Trainer** | 7.7, 7.8, 7.3 |
| M3 | **Logic Circuit Builder** | 10.1, 10.2, 10.3(a)(b)(c) |
| M4 | **Number Systems Suite** | 1.1.1–1.1.6 |
| M5 | **FDE Cycle Simulator** | 3.1.1–3.1.4 |
| M6 | **Sound & Image Lab** | 1.2.2, 1.2.3, 1.3.1, 1.3.2, 1.3.4 (lossy) |
| M7 | **SQL Sandbox** | 9.1–9.4 |
| M8 | **Validation & Test Data Lab** | 7.5(a)(b), 7.6, 2.2.3 (check digit) |
| M9 | **Packet Switching & Error Detection** | 2.1.1, 2.2.1–2.2.4 |

> Note: "8 features" in the brief corresponds to the eight priority areas. Pseudocode + Trace Table were one priority item and are split here into M1 and M2 because they are separate builds sharing one engine. That makes nine modules in total.

### 1.3 Out of scope for v1
- Running Python / Visual Basic / Java (allowed only in the 15-mark scenario question). Decided out of v1 (§11); possible v2 add-on.
- macOS build (Tauri supports it; just not a target here).
- Cloud sync, learner accounts with passwords, online leaderboards.
- Paper 1 recall topics better served by flashcards (I/O devices, storage media, cloud, USB, browser functions, robotics, IDE features).

---

## 2. Technology stack

| Layer | Choice | Reason |
|------|--------|-----|
| Shell | **Tauri 2.x** (Rust) | Small installers, low RAM use, native installers for Windows and Linux |
| Frontend | **React 19 + TypeScript + Vite** | Large ecosystem; well-trodden path with Tauri |
| Styling | Tailwind CSS + CSS variables for theming | Fast to build; light, dark and "projector" themes |
| State | Zustand | Simple and lightweight per-module stores |
| Code editor | **CodeMirror 6** with a custom 0478 pseudocode language mode | Lightweight, extensible, works in both WebView2 and WebKitGTK |
| Diagrams | Hand-built **SVG** components (gates, CPU, network) | Gate symbols must match the syllabus exactly; full control over animation |
| Animation | Framer Motion (UI) + requestAnimationFrame (simulations) | Smooth step-through animations |
| Audio | Web Audio API | Playback for the sampling lab |
| Persistence | `tauri-plugin-store` (settings, profiles) + `tauri-plugin-sql` (SQLite) for progress/attempt history | Local and offline; survives app updates |
| File I/O | `tauri-plugin-dialog` + `tauri-plugin-fs` (scoped) | Import/export of content packs and results CSV |
| Testing | Vitest, fast-check (property tests), Testing Library, WebdriverIO + `tauri-driver` (end-to-end on Windows and Linux) | |
| Monorepo | pnpm workspaces | Engines as separate packages |
| CI/CD | GitHub Actions + `tauri-apps/tauri-action` (matrix: `windows-latest`, `ubuntu-22.04`) | Builds installers on each tagged release |

**Rust side is kept thin:** window management, persistence, file dialogs, logging and (optionally) the updater. All teaching logic lives in TypeScript packages.

---

## 3. Repository structure

```
syllabus_studio/
├─ apps/
│  └─ desktop/
│     ├─ src/                    # React app shell, routes, module UIs
│     │  ├─ modules/
│     │  │  ├─ pseudocode/ trace/ logic/ numbers/ fde/
│     │  │  ├─ media/ sql/ validation/ network/
│     │  ├─ shared/              # layout, question player, feedback UI
│     │  └─ main.tsx
│     ├─ src-tauri/
│     │  ├─ src/                 # main.rs, commands (persistence, export)
│     │  ├─ capabilities/        # Tauri 2 permission sets (least privilege)
│     │  ├─ icons/
│     │  └─ tauri.conf.json
│     └─ e2e/                    # WebdriverIO specs
├─ packages/
│  ├─ pseudocode-engine/         # lexer, parser, checker, stepping evaluator
│  ├─ trace-engine/              # trace generation + marking (uses pseudocode-engine)
│  ├─ logic-engine/              # expression parser, circuit graph, truth tables
│  ├─ number-engine/             # conversions, add/overflow, shifts, two's complement
│  ├─ cpu-engine/                # teaching CPU, micro-step FDE model
│  ├─ media-engine/              # sampling/quantisation, palette reduction, file sizes
│  ├─ sql-engine/                # 0478 SQL subset parser + executor
│  ├─ validation-engine/         # rule checks, test-data classification, check digits
│  ├─ netsim-engine/             # packets, routing, parity/checksum/echo/ARQ
│  ├─ question-engine/           # seeded generators, marking, hints, content packs
│  └─ ui-kit/                    # shared components (bit register, keypad, tables)
├─ content/                      # bundled question banks, datasets, audio clips, images (JSON + assets)
├─ docs/                         # this plan, ADRs, content-pack schema
└─ .github/workflows/
```

---

## 4. Shared foundations (built first)

### 4.1 App shell
- Home screen with one tile per module, grouped by **Paper 1** and **Paper 2**, each showing its syllabus references.
- Each module has three modes: **Explore** (sandbox), **Practise** (generated questions, instant feedback) and **Challenge** (timed set, marked at the end, no hints).
- A syllabus-reference badge on every screen (e.g. `1.1.6`), so learners and the teacher can map activities to the syllabus.
- Themes: Light, Dark, **Projector** (large fonts, high contrast for whole-class teaching).

### 4.2 Question engine (`question-engine`)
- **Generator interface:** `generate(seed, difficulty) → { prompt, inputs, expected, markScheme, hints[], workedSolution }`. Seeded, so a teacher can give the whole class "Set 4271" and everyone gets identical questions.
- **Marking interface:** `mark(response, expected) → { score, maxScore, perPartFeedback[] }`. Supports partial credit in the style of a mark scheme.
- **Worked solutions** show method, not just the answer. This matters because both papers are calculator-free.
- **Content packs:** JSON files (schema-versioned) holding authored questions, trace-table programs, SQL datasets, logic problem statements and check-digit algorithms. Teachers can import and export them through the file dialog.

### 4.3 Profiles and progress
- Shared lab PCs → **local learner profiles** (name + class, no passwords). Stored per OS user in the app data directory.
- Attempts are logged to SQLite (module, syllabus ref, seed, score, time taken, date).
- Progress view: mastery per syllabus reference (e.g. 7.7 trace tables 82%).
- **Teacher mode** (PIN-protected): reveal answers, author/import content packs, export class results as CSV.

### 4.4 Syllabus fidelity rules (apply across modules)
- Storage units use **1024**, with the names bit, nibble, byte, KiB, MiB, GiB, TiB, PiB, EiB.
- Pseudocode is displayed in a monospace font in the syllabus style: Courier New on Windows; a bundled OFL-licensed Courier-style font (e.g. Courier Prime) on Linux.
- Terminology appears exactly as the syllabus writes it (e.g. "originator's address", "payload", "trailer").
- Logic gate symbols follow syllabus section 4 (distinctive-shape symbols).

---

## 5. Module specifications

### M1 — Pseudocode Interpreter
**Purpose:** Let learners write, run, step through and debug pseudocode exactly as it appears in the exam.

**Language support (from syllabus section 4):**
- Declarations: `DECLARE <id> : <type>`, `CONSTANT <id> ← <literal>` (literal values only; reject expressions).
- Types: `INTEGER`, `REAL`, `CHAR`, `STRING`, `BOOLEAN`. Literal rules enforced: a real needs a digit on both sides of the point (`4.0`, `0.3`); char uses single quotes; string uses double quotes.
- Assignment `←`. The editor auto-converts a typed `<-` into `←` and normalises curly quotes pasted from Word or PDF.
- Arithmetic `+ - * / ^`, `DIV`, `MOD` (accept both function form `DIV(10, 3)` and infix). `/` always returns REAL.
- Relational `= < <= > >= <>`; logical `AND OR NOT`.
- `IF … THEN … ELSE … ENDIF` (nested), `CASE OF … OTHERWISE … ENDCASE` (cases tested in order, first match wins).
- `FOR … TO … [STEP n] … NEXT` (including negative step; zero iterations when the start is already past the end), `REPEAT … UNTIL`, `WHILE … DO … ENDWHILE`.
- 1D and 2D arrays with declared bounds `ARRAY[l:u]` / `ARRAY[l1:u1, l2:u2]`; runtime bounds checking with a friendly error message.
- `INPUT` (converted to the declared type, with a clear error on mismatch) and `OUTPUT` (several comma-separated values joined).
- String routines: `LENGTH`, `LCASE`, `UCASE`, `SUBSTRING(s, start, length)` (1-based).
- Library routines: `ROUND(x, places)`, `RANDOM()` (0 to 1 inclusive), matching the version 6 wording for ROUND.
- `PROCEDURE` / `FUNCTION … RETURNS` with up to three parameters (passed by value); `CALL` for procedures only; functions used only inside expressions; `RETURN`.
- File handling: `OPENFILE <name> FOR READ|WRITE`, `READFILE`, `WRITEFILE`, `CLOSEFILE`. Files live in a **virtual file system** panel that learners can edit. WRITE mode visibly creates an empty file, wiping any existing contents. A file can be open in one mode only.
- Comments `//`.

**Exam-style checker (warnings, not errors):** identifier rules (start with a capital letter, letters and digits only, no underscores, no keywords), identifiers treated as case-insensitive (e.g. warn if `Countdown` and `CountDown` both appear), procedures and functions defined at the start, more than three parameters, more than three levels of nesting, `CALL` used with a function, and using a variable that was never declared (can be switched between warning and error).

**Architecture:**
1. Lexer → tokens with line and column.
2. Recursive-descent parser → typed AST.
3. Static checker → errors and exam-style warnings.
4. **Stepping evaluator** written as a generator that yields after every statement and expression. This one design powers Run, Step, Step Over, breakpoints, the variable watch panel, the call stack view and M2's trace generation.
5. Safety limits: maximum step count and maximum output lines, so infinite loops can be stopped cleanly.

**UI:** editor with line numbers and syntax highlighting · Run / Step / Pause / Reset · console with INPUT prompts · variables panel (scalars, array grid view highlighting the current index, local and global scope shown separately) · virtual files panel · error list with plain-English messages that point to the line.

**Extras:**
- Example library: every pseudocode example in the syllabus, plus the standard methods (linear search, bubble sort, totalling, counting, max/min/average).
- **Scenario workspace** for the 15-mark question, scaffolding the five-step technique (deconstruct the question → skeleton from the bullet points → toolkit of standard sub-algorithms → assemble → self-check). Each step has a checklist pane beside the editor.
- Algorithm visualiser for linear search and bubble sort, driven by the same evaluator (comparison and swap counters, early exit when no swaps are made).

**Acceptance criteria:**
- All pseudocode examples in syllabus pages 35–48 parse and produce the documented results (golden tests).
- At least 40 past-paper-style algorithms run correctly.
- A 10,000-iteration loop runs in under 1 s on the reference low-spec PC.

### M2 — Trace Table Trainer
**Purpose:** Practise 7.7 (completing a trace table for a dry run) and 7.8 (finding and fixing errors).

- The trace engine runs a program through M1's evaluator with given inputs and records events (variable changes, outputs, prompts). From these it builds the **expected trace table** using the Cambridge convention: a new value is written only when a variable changes, with an OUTPUT column.
- Columns and their order are taken from the question (authored) or generated automatically from the variables in the program.
- **Modes:**
  - *Guided:* fill in one row, check it, see which line caused the change.
  - *Exam:* fill in the whole table, then get it marked cell by cell.
  - *Spot the bug:* a program with a planted error. The learner selects the faulty line, types a correction, and the engine re-runs it against test inputs to confirm the fix.
- Tolerant marking: switchable leniency for blank versus repeated values, and for when an output appears in the same row or the next one. Teacher-configurable.
- Content: about 30 authored programs at launch, covering totalling, counting, max/min, nested loops, string handling and arrays.

**Acceptance criteria:** expected tables for the authored set have been reviewed by hand; marking agrees with a human marker on 50 sample learner responses.

### M3 — Logic Circuit Builder
**Purpose:** All of topic 10. Gates: NOT, AND, OR, NAND, NOR, XOR. NOT has one input; every other gate has exactly two. Circuits have at most three inputs (A, B, C) and one output.

- **Canvas:** drag gates from a palette and wire outputs to inputs. Live evaluation: click input switches to toggle them and watch signals flow (wires coloured by value, colour-blind-safe and also patterned).
- **Truth table panel:** generated live in the standard order 000 → 111, with intermediate columns that can be switched on.
- **Expression parser** for forms like `X = (A AND B) OR NOT C`. Mixing different binary operators without brackets is rejected with a hint, because Cambridge expressions are bracketed. NOT has the highest precedence.
- **Six conversion trainers** (10.3): problem statement → circuit / table / expression; expression → circuit / table; circuit → table / expression; truth table → circuit / expression.
- **Marking:**
  - Functional equivalence, by comparing truth tables.
  - **Structural faithfulness:** the syllabus says circuits must be drawn for the statement given, without simplification. So when building from a statement or expression, the gate structure is compared as well, and a correct but simplified circuit gets feedback rather than full marks.
- Problem statements come from an authored scenario bank (e.g. alarm, greenhouse, safety interlock), which teachers can extend.

**Acceptance criteria:** property tests confirm expression → circuit → truth table → expression round trips give the same truth table; the gate symbols are checked visually against syllabus section 4.

### M4 — Number Systems Suite
Four tools sharing one bit-register UI component:
1. **Converter trainer (1.1.2):** denary ↔ binary ↔ hex, up to 16 bits. Shows working with place-value columns (binary), repeated division or subtraction (denary → binary), and grouping into nibbles (binary ↔ hex).
2. **8-bit binary adder (1.1.4):** column-by-column addition with carry bits; the overflow flag is raised when the result is over 255, with a "why overflow happens" explanation.
3. **Logical shift visualiser (1.1.5):** left and right shifts, single or multiple places. Bits shifted out fall off and zeros fill in. Shows the ×2ⁿ / ÷2ⁿ effect and flags when lost bits make the result inaccurate.
4. **Two's complement builder (1.1.6):** 8-bit register with a −128 MSB column. Converts both ways for positive and negative values, with an animated "flip the bits, add 1" method and its reverse.
- A **hex in context** panel (1.1.3): MAC addresses, HTML colour codes, error codes, memory dumps.

**Acceptance criteria:** fast-check property tests across the full valid range (0–65535; −128 to 127) for every conversion.

### M5 — FDE Cycle Simulator
**Purpose:** 3.1.1–3.1.4. Von Neumann CPU with ALU, CU, PC, MAR, MDR, CIR, ACC, the address/data/control buses, and RAM.

- **Teaching CPU** with a small instruction set (e.g. `LDA`, `STA`, `ADD`, `SUB`, `INP`, `OUT`, `JMP`, `BRZ`, `HLT`) and 32 memory locations. The UI makes clear that the particular mnemonics are not examined, while the idea of an instruction set (3.1.4) is.
- **Micro-step mode**, with each step described in exam-mark-scheme language:
  1. The PC's address is copied to the MAR via the address bus.
  2. A read signal is sent on the control bus.
  3. The instruction at that address goes to the MDR via the data bus.
  4. The PC is incremented.
  5. The MDR's contents are copied to the CIR.
  6. The CU decodes the instruction.
  7. Execute: e.g. operand address to MAR, data to MDR, ALU calculation, result in ACC.
- Animated data movement along the buses; registers flash when they change.
- Speed control (micro-step, instruction step, run).
- **Quiz overlay:** "Which register holds the address of the next instruction?" and similar, drawn from the live state.
- **Performance sandbox** (3.1.3, stretch goal): change the number of cores, cache size and clock speed, and compare how long a workload takes, with the trade-offs explained.

**Acceptance criteria:** step sequences checked against Cambridge mark-scheme wording; the sample programs (add two numbers, countdown, input and double) run correctly.

### M6 — Sound & Image Lab
**Sound (1.2.2):**
- Sources: synthesised waves (sine, square, combinations) and bundled royalty-free short clips. No microphone dependency, which avoids WebView permission problems on Linux.
- Sliders for **sample rate** (e.g. 1 kHz–44.1 kHz) and **sample resolution** (1–16 bits). Draws the original wave, sample points, and the stepped reconstruction after quantisation.
- **Playback:** the sampled and quantised signal is upsampled by sample-and-hold to the device's sample rate before Web Audio plays it. This avoids differences in `AudioContext` sample-rate support between WebView2 and WebKitGTK.
- Live file size = sample rate × resolution × length (bits), shown converted step by step to bytes / KiB / MiB using 1024.

**Image (1.2.3):**
- Pixel editor (4×4 up to 64×64) plus bundled photos that can be downsampled.
- **Resolution** slider and **colour depth** slider (1, 2, 4, 8, 16, 24 bits). The palette shrinks to 2ⁿ colours; colour reduction shown with nearest-colour matching.
- Live file size = width × height × colour depth, with working shown.

**Compression (1.3.4):** lossy compression demonstrated by permanently lowering resolution, colour depth or sample rate (with an "undo is impossible" moment).

**Calculation trainer (1.3.2):** generated file-size questions, answered in a specified unit, with marked working.

> Run-length encoding (RLE) for lossless compression fits naturally here as a stretch item: an encode/decode grid that shows when RLE makes a file larger.

### M7 — SQL Sandbox
**Purpose:** 9.1–9.4 with a single table only.

- A **custom SQL-subset engine** in TypeScript (not SQLite). This allows only syllabus keywords, so errors such as "`GROUP BY` isn't part of 0478" can be explained, and results are predictable.
- Grammar:
  ```
  SELECT <fieldlist | * | SUM(field) | COUNT(field | *)>
  FROM <table>
  [WHERE <condition> {AND|OR <condition>}]   -- = < <= > >= <>
  [ORDER BY <field> [ASC|DESC|ASCENDING|DESCENDING]]
  ```
- Data types (9.2): text/alphanumeric, character, Boolean, integer, real, date/time.
- **Modes:**
  - *Sandbox:* run queries on bundled datasets (e.g. library books, sports results, school shop).
  - *Predict the output:* the learner fills in the result grid before running. This targets the 9.4 skill of identifying the output.
  - *Complete the script:* fill gaps in a query so it produces the target output.
  - *Table designer* (9.1–9.3): given storage requirements, define the fields, pick data types and a primary key. The engine checks that the key is unique in the sample data and explains why other choices don't work.
- Teachers can add datasets through content packs (CSV import with a type-mapping dialog).

### M8 — Validation & Test Data Lab
- **Rule builder (7.5a):** attach range, length, type, presence, format and check-digit checks to the fields of a mock data-entry form. Try entries and see which check rejects them and why.
- **Verification (7.5b):** double-entry check (re-type and compare) and visual check (a side-by-side confirmation screen), each with its purpose explained.
- **Test data classifier (7.6):** given a rule (e.g. whole number 1–100), classify values as **normal, abnormal, extreme or boundary**, using the syllabus definitions:
  - Extreme = largest or smallest acceptable value (1, 100).
  - Boundary = largest or smallest acceptable value **and** the matching smallest or largest rejected value (0/1 and 100/101).
  - This is a frequent point of confusion, so feedback quotes the definitions word for word.
- **Pseudocode export:** turn a rule into a validation loop in 0478 pseudocode (e.g. `REPEAT … UNTIL`) that opens directly in M1.
- **Check digits (2.2.3):** ISBN-13 and EAN-13 built in, plus a **configurable weighted-modulo algorithm**, since exam questions usually provide their own. Shows that single-digit errors and transpositions are detected.

### M9 — Packet Switching & Error Detection
**Packets (2.1.1):**
- Learners type a message, which is split into packets. Each packet shows its **header** (destination address, packet number, originator's address), **payload** and **trailer**.
- A network map of routers. Packets take different routes, with congestion and link failures that can be switched on. Packets arrive out of order and are reordered once the last one arrives.

**Errors (2.2.1–2.2.2):**
- Interference injector, causing data loss, data gain or data change.
- **Parity:** odd or even, a parity byte, and a **parity block** grid where the learner finds the corrupted bit from the row and column that fail.
- **Checksum:** default algorithm configurable by the teacher (exam questions describe the method).
- **Echo check:** the receiver sends the data back and the sender compares, including the case where the error happened on the way back.

**ARQ (2.2.4):** sender/receiver timeline with positive and negative acknowledgements, a visible timeout countdown, and automatic resend.

**Stretch:** serial vs parallel and simplex / half-duplex / full-duplex animations (2.1.2).

---

## 6. Non-functional requirements

| Area | Target |
|------|--------|
| Offline | 100% of features work with no network |
| Reference hardware | Windows 10, 4 GB RAM, dual-core CPU, 1366×768; Ubuntu 22.04 equivalent |
| Startup | < 3 s to home screen on reference hardware |
| Installer size | ≈ 10–20 MB (excluding the WebView2 runtime) |
| Memory | < 300 MB in typical use |
| Accessibility | Keyboard navigable; colour-blind-safe palettes with a second cue (pattern, label); text scales to 200%; projector theme |
| Privacy | Learner data stays on the device; export only through explicit teacher action |
| Security | Tauri 2 capabilities restricted to the minimum: fs scoped to the app data dir + user-chosen files; no shell, no HTTP plugin |

---

## 7. Packaging and deployment

### Windows
- **NSIS installer** with per-user install mode, so no admin rights are needed. This suits locked-down lab PCs.
- **MSI** as well, for central rollout via Group Policy where IT manages the labs.
- **WebView2 handling:** Windows 10/11 machines normally already have WebView2. For labs with poor or no internet, build a variant that bundles the WebView2 offline installer (larger download, works anywhere) and distribute it by USB or a network share.
- **Code signing:** builds ship **unsigned** (decided, see §11). Unsigned builds trigger SmartScreen warnings, so the install guide documents the "More info → Run anyway" steps, with screenshots. Per-user NSIS install still needs no admin rights.

### Distribution
- **Primary:** installers copied to a USB drive or the school network share.
- **Secondary:** the same installers published as a public download on **GitHub Releases** (Windows NSIS + MSI, Linux AppImage + .deb), with SHA-256 checksums listed in the release notes so unsigned files can be verified.

### Linux
- **AppImage** (portable, no install, good for mixed distros) and **.deb** (Ubuntu/Debian labs). `.rpm` optional.
- Runtime dependency: `libwebkit2gtk-4.1` (Tauri 2). Document this for older distros.
- For sound: confirm the GStreamer plugins that WebKitGTK needs for Web Audio are present on target distros, and add them to the .deb dependencies.

### Updates
- Offline-first: new versions are distributed as installers (USB / share / download).
- Optional `tauri-plugin-updater` against a static release feed for internet-connected machines, off by default.

### CI/CD
- GitHub Actions matrix (`windows-latest`, `ubuntu-22.04`). On every PR: lint, type-check, unit tests and e2e tests. On a version tag: build installers with `tauri-action` and attach them to a draft GitHub Release.

---

## 8. Testing strategy

| Level | Tooling | What |
|------|---------|------|
| Engine unit tests | Vitest | Every engine; golden tests drawn from syllabus examples and past-paper-style questions |
| Property tests | fast-check | Number conversions (full range), logic round-trips, SQL subset (results compared with a reference implementation on random data), check-digit detection |
| Interpreter conformance | Vitest + `.pseudo` fixtures | A test suite of programs with expected outputs and errors, including edge cases (negative STEP, empty FOR range, CASE fall-through, file WRITE wiping a file) |
| Component tests | Testing Library | Question player, editors, bit registers |
| End-to-end | WebdriverIO + `tauri-driver` | Smoke paths per module on Windows and Linux in CI |
| Cross-WebView visual check | Manual checklist per release | WebView2 vs WebKitGTK rendering, fonts, audio |
| Classroom pilot | Real lab, real learners | Usability, performance on lab hardware, marking accuracy against teacher judgement |

---

## 9. Delivery plan

Estimates are **focused developer-weeks** for one developer. Calendar time will be longer alongside teaching.

| Phase | Content | Est. | Milestone |
|------|---------|------|-----------|
| **0. Foundations** | Monorepo, Tauri 2 scaffold, app shell, themes, profiles, SQLite progress store, question engine, content-pack schema, CI building both OS installers | 2 wks | Empty app installs and runs on Windows and Linux lab PCs |
| **1. M1 Pseudocode Interpreter** | Lexer, parser, checker, stepping evaluator, editor, panels, virtual files, example library | 5 wks | Runs all syllabus examples |
| **2. M2 Trace Table Trainer** | Trace generation, marking, guided/exam/bug modes, 30 programs | 2 wks | |
| **3. M3 Logic Circuit Builder** | Canvas, gates, live truth tables, expression parser, six trainers, structural marking | 3 wks | **v0.1 release:** M1–M3 classroom pilot (core of Paper 2) |
| **4. M4 Number Systems Suite** | Four tools + hex in context | 2 wks | |
| **5. M7 SQL Sandbox** | Subset engine, four modes, datasets | 2 wks | |
| **6. M8 Validation & Test Data Lab** | Rule builder, verification, classifier, check digits, pseudocode export | 1.5 wks | **v0.2 release:** all of Paper 2 covered + number systems |
| **7. M5 FDE Cycle Simulator** | Teaching CPU, micro-step animation, quiz overlay | 2.5 wks | |
| **8. M6 Sound & Image Lab** | Sampling, quantisation, playback, pixel/colour depth, file-size trainer | 2 wks | |
| **9. M9 Packet Switching & Error Detection** | Network sim, parity/checksum/echo, ARQ | 3 wks | |
| **10. Hardening & release** | Cross-WebView QA, accessibility pass, performance tuning on lab PCs, signing, installers, teacher guide | 2 wks | **v1.0** |
| | **Total** | **≈ 27 wks** | |

**Order:** Paper 2 tools come first because they cover the skills learners can't currently practise anywhere else (running real exam pseudocode, auto-marked trace tables, logic circuits). Paper 1 simulations follow.

---

## 10. Risks and mitigations

| Risk | Impact | Mitigation |
|------|--------|-----------|
| Rendering or audio differences between WebView2 (Windows) and WebKitGTK (Linux) | Features behave differently per OS | Avoid bleeding-edge CSS/JS APIs; sample-and-hold audio playback; run e2e on both OSes in CI; per-release manual checklist |
| Interpreter scope creep or drift from Cambridge conventions | Learners pick up non-exam habits | Section 4 of the syllabus is the specification; conformance test suite; exam-style checker; review against new syllabus versions annually |
| Trace-table convention disagreements | Correct answers marked wrong | Teacher-configurable leniency; review the authored set by hand |
| Locked-down lab PCs (no admin, no internet) | Can't install | NSIS per-user install; AppImage on Linux; offline WebView2 variant |
| Unsigned Windows builds blocked by SmartScreen | Friction for learners at home | Documented "More info → Run anyway" steps; SHA-256 checksums on GitHub Releases; revisit a code-signing certificate if friction proves high |
| Older lab hardware | Sluggish animations | Reference-hardware performance budget; reduced-motion mode; SVG over heavy canvas effects |
| Syllabus updates (a new version is published) | Content out of date | Syllabus version shown in the app; content in packs, so updates don't need a rebuild |

---

## 11. Decisions

| # | Question | Decision |
|---|----------|----------|
| 1 | Frontend framework | **React + TypeScript** (as planned in §2) |
| 2 | Code signing | **Ship unsigned**, with install instructions for SmartScreen (§7) |
| 3 | Distribution | **USB / school share**, plus a **public download on GitHub Releases** (§7) |
| 4 | Learner data | **Local only.** No LMS export or sync format planned; teacher CSV export (§4.3) stays |
| 5 | App name | **SyllabusStudio-0478** (installer, window title, home screen) |
| 6 | Python for the 15-mark scenario question | **Out of v1.** Possible v2 add-on (§1.3) |

---

## 12. Definition of done (per module)

- Every listed syllabus reference has at least one Explore, one Practise and one Challenge activity.
- Engine unit and property tests pass; coverage ≥ 85% on the engine package.
- E2E smoke test passes on Windows and Linux.
- Feedback and worked solutions use syllabus terminology.
- Works offline on the reference hardware within the performance budget.
- Content reviewed by a 0478 teacher for accuracy.
