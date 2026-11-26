# SyllabusStudio-0478

Offline desktop app (Tauri 2) with interactive, auto-marked learning tools for Cambridge IGCSE Computer Science 0478 (2026–2028 syllabus, version 6). Targets Windows 10/11 and Linux (Ubuntu 22.04+ / Debian 12+).

The full plan is in [docs/implementation-plan.md](docs/implementation-plan.md).

## Repository layout

```
apps/desktop/            React + TypeScript UI (Vite, Tailwind, Zustand)
apps/desktop/src-tauri/  Thin Rust shell: window, store, SQLite, logging
packages/question-engine Seeded generators, marking, content-pack schema
packages/pseudocode-engine 0478 pseudocode: lexer, parser, checker, stepping evaluator, examples
packages/trace-engine    Trace-table generation, lenient marking, spot-the-bug fix checking
packages/logic-engine    Logic expressions, circuits, truth tables, auto-layout, structural marking
packages/cpu-engine      Teaching CPU: instruction set, assembler, micro-step FDE cycle, live quiz, performance model
packages/media-engine    Sampling and quantisation, colour depth and palettes, file sizes with 1024-based working, RLE, generators
packages/network-engine  Packets and routing, interference, parity and parity blocks, checksums, echo checks, ARQ timeline, generators
packages/number-engine   Number conversions with working, binary addition, shifts, two's complement, generators
packages/sql-engine      The 0478 SQL subset: parser, executor, clause-by-clause marking, generators
packages/validation-engine Validation checks, pseudocode export, test data, check digits, generators
content/                 Bundled content packs (JSON), e.g. trace programs and planted-bug programs
docs/                    Plan, teacher guide, content-pack schema, release checklist
.github/workflows/       CI (checks + installer builds) and tagged releases
```

Teaching logic lives in TypeScript packages under `packages/`, kept independent of the UI so each engine can be tested on its own.

## Prerequisites

- Node.js 22.12 or newer, and pnpm 12 (`npm install -g pnpm@12`, or prefix commands with `npx pnpm@12`)
- Rust (stable, MSVC toolchain on Windows)
- Tauri system dependencies: WebView2 and the MSVC build tools on Windows; on Linux
  `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`

## Commands

| Command | What it does |
|---------|--------------|
| `pnpm install` | Install all workspace dependencies |
| `pnpm dev` | Run the desktop app with hot reload |
| `pnpm dev:web` | Run the UI in a browser at http://localhost:1420 (no Rust needed; settings use localStorage, progress is kept in memory) |
| `pnpm build` | Build installers for the current OS (Windows: NSIS + MSI; Linux: AppImage + .deb) |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | Checks run by CI; `pnpm check` runs all three |

## Where data is stored

Everything stays on the computer, in folders that belong to the signed-in OS user. On Windows all the files are in `%APPDATA%\org.syllabusstudio.igcse0478`. On Linux:

- `settings.json`: theme, trace marking options, checksum method (`~/.local/share/org.syllabusstudio.igcse0478`)
- `profiles.json`: learner profiles, name and class, no passwords (same folder)
- `pseudocode.json`: each learner's unsaved M1 program (same folder)
- `teacher.json`: teacher PIN (salted SHA-256 hash) and setting locks; delete it to reset a forgotten PIN (same folder)
- `content.json`: content packs imported by a teacher (same folder)
- `progress.db`: SQLite attempt history (`~/.config/org.syllabusstudio.igcse0478`; schema in `apps/desktop/src-tauri/migrations`)

## Releases

Follow [docs/release-checklist.md](docs/release-checklist.md), then push a tag such as `v1.0.0`. The release workflow builds Windows and Linux installers, attaches them to a **draft** GitHub Release with a `SHA256SUMS.txt`, and waits for you to publish it. Builds are unsigned; the release notes point users to the SmartScreen "More info → Run anyway" steps.

## Known limitation: Windows Application Control

On PCs with Smart App Control or an App Control (WDAC) policy, Windows blocks freshly compiled, unsigned programs. That includes the Tauri CLI's native module, Cargo build scripts and `cargo fmt`. On such a machine `pnpm dev:web`, `pnpm lint`, `pnpm typecheck` and `pnpm test` work, but Rust builds don't. Build in CI, in WSL2, or on a machine without the policy.
