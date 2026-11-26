# Release checklist

Run through this for every release. The automated checks catch most problems, but the two WebViews (WebView2 on Windows, WebKitGTK on Linux) render fonts, audio and SVG differently, so some checks need a person on real hardware (plan §8).

## 1. Before tagging

- [ ] `pnpm check` passes (lint, typecheck, all tests).
- [ ] Version is the same in `apps/desktop/package.json`, `apps/desktop/src-tauri/tauri.conf.json`, `apps/desktop/src-tauri/Cargo.toml` (and `Cargo.lock`).
- [ ] The teacher guide (`docs/teacher-guide.md`) names the new version's installer files and describes any new features.
- [ ] Accessibility sweep (axe-core, WCAG 2.1 AA) shows no violations on every module, mode and Explore tool, in the Light, Dark and Projector themes.
- [ ] `pnpm build` on Windows produces the NSIS and MSI installers.

## 2. Installed-app smoke test (Windows)

On a PC with the previous version installed and some learner data:

- [ ] Install the new setup.exe over the old version **without administrator rights**. The installed version is the new one.
- [ ] Existing learners, progress and teacher settings are still there.
- [ ] Each module opens, and Explore, Practise and Challenge all work. Practise answers are recorded in Progress.
- [ ] After a restart, progress is still there.
- [ ] Teacher area: PIN, CSV export (both kinds) to a chosen folder, content-pack import (a good pack and a broken one), and locking settings.
- [ ] Delete a learner, then immediately end the process in Task Manager; on restart the learner is still gone.

## 3. Cross-WebView checks (Windows WebView2 and Linux WebKitGTK)

Check each on both platforms, in all three themes:

- [ ] Fonts: pseudocode in Courier New (Windows) or the bundled Courier Prime (Linux); `←` arrows display correctly.
- [ ] M1: editor typing, `<-` becoming `←`, breakpoints, stepping, Files panel.
- [ ] M3: circuit canvas wiring with the mouse and with keyboard wiring; gate symbols draw correctly.
- [ ] M5: values move along the buses during micro-steps; the run speeds work.
- [ ] M6: **audio plays** for the original and sampled sounds (Linux needs PulseAudio or PipeWire); pictures are crisp, not blurred, when scaled up.
- [ ] M9: packets move across the network map; the ARQ timeline animates and the countdown runs.
- [ ] Teacher CSV export and content-pack import open the system's save and open dialogs.
- [ ] Projector theme is readable from the back of the room.

## 4. Performance on lab PCs

On the oldest PC model in the lab (note its CPU and RAM):

- [ ] Start-up to the learner screen in under 3 seconds.
- [ ] Opening any module in under 1 second.
- [ ] M5 Run and the M9 animations are smooth.

## 5. Publishing

- [ ] Push the tag (e.g. `v1.0.0`). The release workflow builds the installers and opens a **draft** GitHub Release with `SHA256SUMS.txt`.
- [ ] Download the draft's installers, check their hashes against `SHA256SUMS.txt`, and install one.
- [ ] Publish the release, and copy the installers and the teacher guide to the school share or USB sticks.
