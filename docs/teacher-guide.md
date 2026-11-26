# SyllabusStudio-0478: teacher guide (v1.0)

SyllabusStudio-0478 is a set of nine interactive, auto-marked tools for the Cambridge IGCSE Computer Science 0478 syllabus (2026–2028). It works entirely offline: there are no accounts, and nothing is sent over the internet.

| Tool | Paper | Syllabus | What learners do |
|------|-------|----------|------------------|
| **M1 Pseudocode Interpreter** | 2 | 7.2(c), 7.3, 7.4, 7.9, 8.1–8.3 | Write, run and step through exam-style pseudocode; predict outputs; complete programs |
| **M2 Trace Table Trainer** | 2 | 7.7, 7.8 | Complete trace tables; find and fix errors in programs |
| **M3 Logic Circuit Builder** | 2 | 10.1–10.3 | Build circuits; convert between statements, expressions, circuits and truth tables |
| **M4 Number Systems Suite** | 1 | 1.1.1–1.1.6 | Binary, denary and hex with working; binary addition and overflow; shifts; two's complement |
| **M5 FDE Cycle Simulator** | 1 | 3.1.1–3.1.4 | Watch the fetch–decode–execute cycle step by step; cores, cache and clock |
| **M6 Sound & Image Lab** | 1 | 1.2.2, 1.2.3, 1.3.1–1.3.4 | Sampling, resolution and colour depth; file sizes; lossy compression and RLE |
| **M7 SQL Sandbox** | 2 | 9.1–9.4 | Design single-table databases and write the 0478 subset of SQL |
| **M8 Validation & Test Data Lab** | 2 | 7.5, 7.6, 2.2.3 | Validation and verification checks; normal, abnormal, extreme and boundary data; check digits |
| **M9 Packet Switching & Error Detection** | 1 | 2.1.1, 2.2.1–2.2.4 | Packets and routing; parity, checksums and echo checks; ARQ |

---

## 1. Installing

### Windows 10 / 11

Two installers are provided. Use one of them:

- **`SyllabusStudio-0478_1.0.0_x64-setup.exe`** installs for the signed-in user only and **needs no administrator rights**. Use this on locked-down lab PCs.
- **`SyllabusStudio-0478_1.0.0_x64_en-US.msi`** is for IT staff deploying to many PCs (for example with Group Policy). It needs administrator rights.

**The app is not code-signed**, so Windows SmartScreen shows a warning the first time:

1. Run the installer. If you see *“Windows protected your PC”*, click **More info**.
2. Click **Run anyway**.
3. Follow the installer. SyllabusStudio-0478 then appears in the Start menu.

If your school's security software blocks unsigned programs completely, ask IT to allow the installer, or to deploy the MSI.

The app needs **Microsoft Edge WebView2**, which is already installed on Windows 10/11 PCs that receive updates. On a PC without it, the setup installer downloads it, which needs internet access once.

**Upgrading** from an earlier version: run the new installer over the top. Learners, progress and teacher settings are kept.

### Checking the download (optional)

Each release includes `SHA256SUMS.txt`. In PowerShell:

```powershell
Get-FileHash .\SyllabusStudio-0478_1.0.0_x64-setup.exe -Algorithm SHA256
```

The value shown should match the line for that file in `SHA256SUMS.txt`.

### Linux (Ubuntu 22.04+ / Debian 12+)

- **AppImage:** make it executable (`chmod +x SyllabusStudio-0478_*.AppImage`) and run it. Nothing is installed.
- **.deb:** `sudo apt install ./SyllabusStudio-0478_1.0.0_amd64.deb` (use the exact file name you downloaded).

---

## 2. Learners and their data

- On first start, each learner adds themselves with a **name and class**. There are no passwords.
- On shared PCs, learners pick their own name from the **Learners** page.
- **Progress** shows each learner's results by syllabus reference, for example *7.7 Trace tables: 82%*.
- Removing a learner also deletes their progress.
- **Theme** (top right): *Light*, *Dark*, or *Projector*, which uses larger, high-contrast text for showing work to the whole class.

**Everything stays on the computer, separately for each Windows or Linux user account.** If learners log in to the lab PCs with their own accounts, each has their own copy; if a class shares one account, they share one list of learners.

| File | What it holds | Windows | Linux |
|------|---------------|---------|-------|
| `profiles.json` | Learners (name and class) | `%APPDATA%\org.syllabusstudio.igcse0478\` | `~/.local/share/org.syllabusstudio.igcse0478/` |
| `progress.db` | Every marked attempt | same folder | `~/.config/org.syllabusstudio.igcse0478/` |
| `settings.json` | Theme, marking options, checksum method | same folder | `~/.local/share/…` |
| `pseudocode.json` | Each learner's unsaved M1 program | same folder | `~/.local/share/…` |
| `teacher.json` | Teacher PIN (hashed) and locks | same folder | `~/.local/share/…` |
| `content.json` | Content packs a teacher imported | same folder | `~/.local/share/…` |

---

## 3. Using the tools in lessons

Every tool has three tabs: **Explore** (a sandbox), **Practise** (generated questions with hints and feedback straight away) and **Challenge** (a timed set, marked at the end, no hints).

### Set numbers: giving the whole class the same questions

Where you see a **Set number** box, everyone who types the same number gets the same questions. Write it on the board, e.g. *“Set 4271”*. Questions can be Foundation, Standard or Stretch.

### M1 Pseudocode Interpreter

- **Examples…** loads ready-made programs: totalling, counting, linear search, bubble sort, validation, CASE, files, procedures and functions.
- **Run** (F5), **Step** (F10), **Step into** (F11), **Step out** (Shift+F11), **Stop** (Shift+F5). Click in the left margin to set a **breakpoint**.
- The **Variables** panel shows values changing, including arrays as grids. The **Files** panel holds text files for `OPENFILE`, `READFILE` and `WRITEFILE`.
- **Problems** lists errors and exam-style warnings, such as underscores in names, more than three parameters, or more than three levels of nesting.
- **Require DECLARE**: untick it to make undeclared variables a warning instead of an error.
- Typing `<-` gives `←`. Code pasted from Word or a PDF has its curly quotes fixed automatically.
- **Practise / Challenge**: *What does this program output?* (a mark per correct line), *Complete the program* (the learner's line is run against tests, so any line that works is accepted), and *Programming concepts* (data types, loop types, subroutines, files).

### M2 Trace Table Trainer

- **Explore**: produces the full trace table for any of 30 programs, or your own. Use it to make answer keys.
- **Practise → Guided trace table**: one row at a time; a wrong value highlights the line of code where that value changes.
- **Practise → Spot the bug**: learners click the faulty line and type a correction. Any fix that passes the tests is accepted.
- **Challenge**: the whole table, marked **one mark per correct column**, as in a mark scheme.
- **Marking options** (under the table): a value may be written again when it hasn't changed; OUTPUT may be one row out. Both are on by default. You can lock them in the teacher area.

### M3 Logic Circuit Builder

- **Explore**: add gates, then click an output pin followed by an input pin to wire them. Click A, B and C to switch them on and off. Wires that are 1 are solid and orange; wires that are 0 are dashed and grey. Type an expression to have its circuit drawn.
- **Practise**: convert between a *statement*, *expression*, *circuit* and *truth table*. Circuits must be drawn **as given**, without simplifying; a correct but simplified answer gets 1 of 2 marks.
- **Connections (keyboard wiring)**, under the canvas, lets learners build a circuit without a mouse.

### M4 Number Systems Suite

- **Explore**: a converter with working (place values, subtraction or dividing by 2), hex in context, binary addition with carries and overflow, logical shifts, and two's complement.

### M5 FDE Cycle Simulator

- **Explore → FDE cycle simulator**: a teaching CPU with 32 memory locations. **Micro-step** shows one step at a time in mark-scheme language (e.g. *“The address in the PC is copied to the MAR”*), with the value moving along the bus. **Whole instruction** and **Run** go faster.
- Four sample programs (add two stored numbers, add two inputs, input and double, countdown). Learners can write their own with the nine instructions shown; the panel explains these mnemonics are made up and not examined.
- **Quiz me as it runs** pauses every few steps with a question drawn from the live state, such as *“Which register will change in the next step?”*
- **Explore → Cores, cache and clock**: change the CPU and compare how long three jobs take, with the limits of each change explained.

### M6 Sound & Image Lab

- **Sound**: change the sample rate and resolution, see the samples and the rebuilt wave, and play both. The file size is worked out step by step.
- **Images**: photos at different resolutions and colour depths, and a pixel editor (mouse, or arrow keys and Space).
- **Compression**: lossy compression of an image and a sound (and the original can't be got back), and run-length encoding of text and pixels, including when RLE makes a file larger.
- **Practise / Challenge** includes a file-size calculation trainer: 1 mark for the size in bits, 1 mark for the converted size. A correct conversion of a wrong bit count still gets its mark.

### M7 SQL Sandbox

- **Explore**: run queries on five tables using only the 0478 subset: `SELECT`, `FROM`, `WHERE` (with `AND` and `OR`), `ORDER BY` (`ASC`/`DESC`), `SUM` and `COUNT`.
- **Practise**: write a query for a given output, predict a query's output, complete a script, and design a table.

### M8 Validation & Test Data Lab

- **Explore**: build validation rules (and send them to M1 as pseudocode), verification checks, test data sorting, and check digits.
- **Boundary data** is marked as a pair: the largest or smallest accepted value with the rejected value next to it, e.g. *0 and 1* for a range starting at 1.

### M9 Packet Switching & Error Detection

- **Packets**: type a message, see each packet's header (destination address, packet number, originator's address), payload and trailer, and watch them cross the network. Click a link to make it congested or broken.
- **Interference and parity**: data loss, gain and change; parity bits (two changed bits aren't detected); a parity block where learners find the changed bit.
- **Checksum and echo check**: choose the checksum method your class uses (you can lock it); the echo check shows the error that happens on the way back.
- **ARQ**: a timeline with acknowledgements, a timeout countdown and resending. Buttons make the next packet get lost or corrupted, or lose an acknowledgement.

---

## 4. The teacher area

Click **Teacher** (top right). The first time, choose a **PIN** of 4 to 8 digits. The PIN keeps learners out on shared computers; it is not strong security.

**Forgotten PIN?** Close the app and delete `teacher.json` from the data folder (section 2). This also removes the locks.

### Results and CSV export

The table lists every learner on this computer, with their marks, their weakest syllabus references and when they were last active. Filter by class, then:

- **Export summary (CSV)**: one row per learner per syllabus reference (attempts, marks, percent).
- **Export every attempt (CSV)**: one row per attempt, with the module, mode, activity and set number.

Open the files in Excel or Google Sheets. Because results stay on each computer, export from each PC the class uses and combine the files.

### Content packs

A content pack is a JSON file of your own material: short-answer questions, trace-table programs, spot-the-bug programs, logic problems, SQL tables and check-digit methods. The format is in [content-pack-schema.md](content-pack-schema.md).

- **Start from a bundled pack** saves one of the app's own packs as an example to copy.
- **Import a pack…** checks the file first. Every program must run, every planted bug must fail its tests until the model fix is applied, and every logic expression must be valid. If anything is wrong, nothing is imported and each problem is listed.
- Imported content is used after a **restart** (the button appears).
- **Short-answer questions** appear as *“Your teacher’s questions”* in Practise for the module whose syllabus references match.
- Imported packs stay on that computer and user account. Import them on each PC the class uses.

### Settings

- **Lock learner settings**: learners can no longer change the trace-table marking options (M2) or the checksum method (M9). Set them as you want first, then lock.
- **Change PIN**, and **Lock the teacher area** when you leave the computer. Leaving the Teacher page also locks it.

---

## 5. Accessibility

- Everything can be used with the keyboard. Logic circuits can be wired with **Connections (keyboard wiring)**, and the M6 pixel editor uses the arrow keys and Space.
- Every screen was checked with an automated accessibility checker (WCAG 2.1 AA) in all three themes.
- The **Projector** theme uses larger text and higher contrast.

---

## 6. Known limitations

- **Unsigned build**: the SmartScreen warning described above.
- **Linux**: the builds come from the automated build server; please report any problems on school hardware.
- **Data is per computer**: there is no syncing between PCs; use CSV export.
- **Syllabus wording**: the test-data definitions in M8 and the step wording in M5 follow the syllabus and mark-scheme style but are not yet checked word for word.

---

## 7. Removing the app

- **Windows**: *Settings → Apps → Installed apps → SyllabusStudio-0478 → Uninstall*. To remove learner data too, delete `%APPDATA%\org.syllabusstudio.igcse0478\`.
- **Linux**: delete the AppImage, or remove the package with `sudo apt remove` followed by the name shown by `apt list --installed | grep -i syllabus`. Learner data is in the folders listed in section 2.

---

## 8. Feedback

Please report anything marked wrongly, wording learners found confusing, slowness on lab PCs (with the PC model and RAM), and what you'd like next.
