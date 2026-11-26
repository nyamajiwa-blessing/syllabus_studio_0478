# SyllabusStudio-0478 v0.2: classroom pilot guide

Version 0.2 is a pilot of six tools from the Cambridge IGCSE Computer Science 0478 syllabus (2026–2028). Version 0.1 had M1–M3; v0.2 adds M4, M7 and M8:

| Tool | Syllabus | What learners do |
|------|----------|------------------|
| **M1 Pseudocode Interpreter** | 7.2(c), 7.3, 7.4, 7.9, 8.1–8.3 | Write, run and step through exam-style pseudocode |
| **M2 Trace Table Trainer** | 7.7, 7.8 | Complete trace tables and find and fix errors in programs |
| **M3 Logic Circuit Builder** | 10.1–10.3 | Build circuits and convert between statements, expressions, circuits and truth tables |
| **M4 Number Systems Suite** *(new)* | 1.1.1–1.1.6 | Convert between binary, denary and hex with working; binary addition and overflow; logical shifts; two's complement |
| **M7 SQL Sandbox** *(new)* | 9.1–9.4 | Design single-table databases and write the 0478 subset of SQL |
| **M8 Validation & Test Data Lab** *(new)* | 7.5, 7.6, 2.2.3 | Validation and verification checks, normal/abnormal/extreme/boundary test data, check digits |

M4 is Paper 1; the others are Paper 2.

**Upgrading from v0.1:** run the v0.2 installer over the top. Learner profiles and progress are kept.

Everything works offline. There are no accounts and no internet connection is needed.

---

## 1. Installing

### Windows 10 / 11

Two installers are provided. Use one of them:

- **`SyllabusStudio-0478_0.2.0_x64-setup.exe`** installs for the signed-in user only and **needs no administrator rights**. Use this on locked-down lab PCs.
- **`SyllabusStudio-0478_0.2.0_x64_en-US.msi`** is for IT staff deploying to many PCs (for example with Group Policy). It needs administrator rights.

**The pilot build is not code-signed**, so Windows SmartScreen shows a warning the first time:

1. Run the installer. If you see *“Windows protected your PC”*, click **More info**.
2. Click **Run anyway**.
3. Follow the installer. SyllabusStudio-0478 then appears in the Start menu.

If your school's security software blocks unsigned programs completely, ask IT to allow the installer, or to deploy the MSI.

The app needs **Microsoft Edge WebView2**, which is already installed on Windows 10/11 PCs that receive updates. On a PC without it, the setup installer downloads it, which needs internet access once.

### Checking the download (optional)

Each release includes `SHA256SUMS.txt`. In PowerShell:

```powershell
Get-FileHash .\SyllabusStudio-0478_0.2.0_x64-setup.exe -Algorithm SHA256
```

The value shown should match the line for that file in `SHA256SUMS.txt`.

### Linux (Ubuntu 22.04+ / Debian 12+)

- **AppImage:** make it executable (`chmod +x SyllabusStudio-0478_*.AppImage`) and run it. Nothing is installed.
- **.deb:** `sudo apt install ./SyllabusStudio-0478_0.2.0_amd64.deb` (use the exact file name you downloaded)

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

Where you see a **Set number** box (Challenge tabs, and generated practice questions), everyone who types the same number gets the same questions. Write it on the board, e.g. *“Set 4271”*.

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

### M4 Number Systems Suite

- **Explore** has five tools:
  - **Converter**: binary, denary and hex, showing the working by place values, by subtracting place values, or by dividing by 2. Learners can click bits to set a number.
  - **Hex in context**: hex used for MAC addresses, error codes, colour codes and memory contents.
  - **Binary addition**: 8-bit addition with carries shown, and overflow flagged.
  - **Logical shifts**: left and right shifts, with the bits that are lost and the 0s filled in highlighted.
  - **Two's complement**: 8-bit values from −128 to 127, where the leftmost bit is worth −128.
- **Practise** and **Challenge** generate conversion, addition, shift and two's complement questions.

### M7 SQL Sandbox

- **Explore**: write and run queries against five ready-made tables, such as a school library and sports-day results. Uses only the 0478 subset: `SELECT`, `FROM`, `WHERE` (with `AND` and `OR`), `ORDER BY` (`ASC`/`DESC`), `SUM` and `COUNT`.
- **Practise** has four kinds of work:
  - **Questions**: write a query that gives exactly the output shown. Feedback says which part of the query is wrong (missing or extra rows, wrong order, wrong fields).
  - **Predict the output**: fill in the table a query would give.
  - **Complete the script**: fill the gaps in a query.
  - **Table designer**: choose a data type for each field and pick the primary key.
- **Challenge**: a mixed set of questions from one set number, marked at the end.

### M8 Validation & Test Data Lab

- **Explore** has four tools:
  - **Validation rules**: build range, length, type, presence, format and check-digit checks for a field and try data against them. **Open as pseudocode…** sends the rules to M1 as a program learners can run.
  - **Verification**: double entry and visual checks on a form.
  - **Test data**: give a rule, and see each value sorted into normal, abnormal, extreme and boundary data with an explanation.
  - **Check digits**: calculate and check ISBN-13, EAN-13, ISBN-10, modulo-10 and modulo-11 check digits, and see which errors (one wrong digit, two digits swapped) each method catches.
- **Practise** and **Challenge**: naming checks, which check rejects some data, classifying and choosing test data, calculating and checking check digits, and verification.
- **Boundary data** is marked as a pair: the largest or smallest accepted value with the rejected value next to it, e.g. *0 and 1* for a range starting at 1. Extreme values also count as one half of a boundary pair.

---

## 4. Known limitations in v0.2

- **No teacher mode yet**: learners can change marking options, and results can't yet be exported as CSV. These are planned for a later version.
- **Content is still growing**: 14 pseudocode examples, 16 trace-table programs, 9 spot-the-bug programs, 15 logic problems, 5 SQL tables and 5 check-digit methods. Teachers can't add their own content yet.
- **M1 has Explore only**: Practise and Challenge for the pseudocode tool are planned.
- **Test-data definitions** in M8 are close to, but not yet word-for-word, the syllabus wording.
- **Unsigned build**: the SmartScreen warning described above.
- **Linux**: not yet tested on school hardware.
- Tools M5, M6 and M9 (FDE cycle, sound and images, networks) show *“planned for delivery phase N”*.

---

## 5. What we'd like to hear from the pilot

Please note anything about:

1. **Installing**: did SmartScreen, antivirus or permissions cause problems? How long did installation take?
2. **Speed**: start-up time, and any slowness on lab PCs (please note the PC model and RAM).
3. **Accuracy**: any pseudocode that ran differently from how you would mark it, any trace table you disagree with, and any logic, number, SQL or test-data answer marked wrongly.
4. **Wording**: error messages or feedback that learners found confusing.
5. **Classroom use**: what worked, what learners got stuck on, and what you'd want next.

---

## 6. Removing the app

- **Windows**: *Settings → Apps → Installed apps → SyllabusStudio-0478 → Uninstall*. To remove learner data too, delete `%APPDATA%\org.syllabusstudio.igcse0478\`.
- **Linux**: delete the AppImage, or remove the package with `sudo apt remove` followed by the name shown by `apt list --installed | grep -i syllabus`. Learner data is in the folders listed in section 2.
