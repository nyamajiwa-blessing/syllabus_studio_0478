# SyllabusStudio-0478 v0.1: classroom pilot guide

Version 0.1 is a pilot of the first three tools, which cover Paper 2 skills from the Cambridge IGCSE Computer Science 0478 syllabus (2026–2028):

| Tool | Syllabus | What learners do |
|------|----------|------------------|
| **M1 Pseudocode Interpreter** | 7.2(c), 7.3, 7.4, 7.9, 8.1–8.3 | Write, run and step through exam-style pseudocode |
| **M2 Trace Table Trainer** | 7.7, 7.8 | Complete trace tables and find and fix errors in programs |
| **M3 Logic Circuit Builder** | 10.1–10.3 | Build circuits and convert between statements, expressions, circuits and truth tables |

Everything works offline. There are no accounts and no internet connection is needed.

---

## 1. Installing

### Windows 10 / 11

Two installers are provided. Use one of them:

- **`SyllabusStudio-0478_0.1.0_x64-setup.exe`** installs for the signed-in user only and **needs no administrator rights**. Use this on locked-down lab PCs.
- **`SyllabusStudio-0478_0.1.0_x64_en-US.msi`** is for IT staff deploying to many PCs (for example with Group Policy). It needs administrator rights.

**The pilot build is not code-signed**, so Windows SmartScreen shows a warning the first time:

1. Run the installer. If you see *“Windows protected your PC”*, click **More info**.
2. Click **Run anyway**.
3. Follow the installer. SyllabusStudio-0478 then appears in the Start menu.

If your school's security software blocks unsigned programs completely, ask IT to allow the installer, or to deploy the MSI.

The app needs **Microsoft Edge WebView2**, which is already installed on Windows 10/11 PCs that receive updates. On a PC without it, the setup installer downloads it, which needs internet access once.

### Checking the download (optional)

Each release includes `SHA256SUMS.txt`. In PowerShell:

```powershell
Get-FileHash .\SyllabusStudio-0478_0.1.0_x64-setup.exe -Algorithm SHA256
```

The value shown should match the line for that file in `SHA256SUMS.txt`.

### Linux (Ubuntu 22.04+ / Debian 12+)

- **AppImage:** make it executable (`chmod +x SyllabusStudio-0478_*.AppImage`) and run it. Nothing is installed.
- **.deb:** `sudo apt install ./SyllabusStudio-0478_0.1.0_amd64.deb` (use the exact file name you downloaded)

The Linux builds come from the automated build server and have not yet been tried on lab hardware. Please report any problems.

---

## 2. First run and learner profiles

- On first start, each learner adds themselves with a **name and class**. There are no passwords.
- On shared PCs, learners pick their own name from the **Learners** page. Each Windows (or Linux) user account has its own separate list.
- **Progress** shows each learner's results by syllabus reference, for example *7.7 Trace tables: 82%*.
- **Data stays on the computer.** Nothing is sent anywhere. The data lives in:
  - Windows: `%APPDATA%\org.syllabusstudio.igcse0478\`
  - Linux: `~/.local/share/org.syllabusstudio.igcse0478/` and `~/.config/org.syllabusstudio.igcse0478/`
- Removing a learner also deletes their progress.

**Theme** (top right): *Light*, *Dark*, or *Projector*, which uses larger, high-contrast text for showing work to the whole class.

---

## 3. Using the tools in lessons

Every tool has three tabs: **Explore** (sandbox), **Practise** (feedback straight away) and **Challenge** (marked at the end, no hints).

### Set numbers: giving the whole class the same questions

Where you see a **Set number** box (M3 Challenge, and generated practice questions), everyone who types the same number gets the same questions. Write it on the board, e.g. *“Set 4271”*.

### M1 Pseudocode Interpreter

- **Examples…** loads ready-made programs: totalling, counting, linear search, bubble sort, validation, CASE, files, procedures and functions.
- **Run** (F5), **Step** (F10), **Step into** (F11), **Step out** (Shift+F11), **Stop** (Shift+F5).
- Click in the left margin to set a **breakpoint**.
- The **Variables** panel shows values changing, including arrays as grids. The **Files** panel holds text files for `OPENFILE`, `READFILE` and `WRITEFILE`.
- **Problems** lists errors and exam-style warnings, such as underscores in names, more than three parameters, or more than three levels of nesting. Click one to jump to the line.
- **Require DECLARE**: untick it to make undeclared variables a warning instead of an error.
- Typing `<-` gives `←`. Code pasted from Word or a PDF has its curly quotes fixed automatically.

### M2 Trace Table Trainer

- **Practise → Guided trace table**: learners fill in one row at a time. A wrong value highlights the line of code where that value changes.
- **Practise → Spot the bug**: learners click the faulty line and type a correction. The fix is tested against sample inputs, and any fix that passes the tests is accepted.
- **Challenge**: learners complete the whole table, and it is marked **one mark per correct column**, as in a mark scheme.
- **Explore**: produces the full trace table for any program. Use it to make answer keys.
- **Marking options** (under the table) control two allowances. Both are on by default:
  - a value may be written again when it hasn't changed;
  - OUTPUT may be one row out.

### M3 Logic Circuit Builder

- **Explore**: add gates, then click an output pin followed by an input pin to wire them. Click A, B and C to switch them on and off.
  - Wires that are 1 are solid and orange; wires that are 0 are dashed and grey.
  - The truth table and expression update as the circuit changes.
  - Type an expression to have its circuit drawn for you.
- **Practise**: convert between a *statement*, *expression*, *circuit* and *truth table*.
  - When converting from a statement or expression, the circuit must be drawn **as given**, without simplifying, as the syllabus requires.
  - A correct but simplified answer gets 1 of 2 marks, with an explanation.
- **Challenge**: five mixed questions from one set number, marked at the end with model answers.
- **Connections (keyboard wiring)**, under the canvas, lets learners build a circuit without a mouse.

---

## 4. Known limitations in v0.1

- **No teacher mode yet**: learners can change marking options, and results can't yet be exported as CSV. These are planned for a later version.
- **Content is still growing**: 14 pseudocode examples, 16 trace-table programs, 9 spot-the-bug programs and 15 logic problems. Teachers can't add their own content yet.
- **Unsigned build**: the SmartScreen warning described above.
- **Linux**: not yet tested on school hardware.
- Tools M4–M9 (number systems, FDE cycle, sound and images, SQL, validation, networks) show *“planned for delivery phase N”*.

---

## 5. What we'd like to hear from the pilot

Please note anything about:

1. **Installing**: did SmartScreen, antivirus or permissions cause problems? How long did installation take?
2. **Speed**: start-up time, and any slowness on lab PCs (please note the PC model and RAM).
3. **Accuracy**: any pseudocode that ran differently from how you would mark it, any trace table you disagree with, and any logic answer marked wrongly.
4. **Wording**: error messages or feedback that learners found confusing.
5. **Classroom use**: what worked, what learners got stuck on, and what you'd want next.

---

## 6. Removing the app

- **Windows**: *Settings → Apps → Installed apps → SyllabusStudio-0478 → Uninstall*. To remove learner data too, delete `%APPDATA%\org.syllabusstudio.igcse0478\`.
- **Linux**: delete the AppImage, or remove the package with `sudo apt remove` followed by the name shown by `apt list --installed | grep -i syllabus`. Learner data is in the folders listed in section 2.
