/**
 * Example library. Every example is also a golden test (examples.test.ts):
 * it must compile without warnings and give `expectedOutput` for `inputs`.
 *
 * TODO(phase 1): add every pseudocode example from syllabus section 4
 * (pages 35–48) as golden tests once their text is entered.
 */
export interface Example {
  id: string;
  title: string;
  category: 'Basics' | 'Standard methods' | 'Subroutines' | 'Strings' | 'Arrays' | 'Files';
  syllabusRefs: string[];
  source: string;
  inputs: string[];
  expectedOutput: string[];
  files?: Record<string, string[]>;
}

const src = (lines: string) => lines.replace(/^\n/, '');

export const EXAMPLES: readonly Example[] = [
  {
    id: 'totalling',
    title: 'Totalling and average',
    category: 'Standard methods',
    syllabusRefs: ['7.4'],
    source: src(`
// Totalling: add up five numbers, then find the average
DECLARE Total : INTEGER
DECLARE Number : INTEGER
DECLARE Count : INTEGER
DECLARE Average : REAL
Total ← 0
FOR Count ← 1 TO 5
    OUTPUT "Enter number ", Count
    INPUT Number
    Total ← Total + Number
NEXT Count
Average ← Total / 5
OUTPUT "Total: ", Total
OUTPUT "Average: ", Average
`),
    inputs: ['4', '8', '15', '16', '23'],
    expectedOutput: ['Enter number 1', 'Enter number 2', 'Enter number 3', 'Enter number 4', 'Enter number 5', 'Total: 66', 'Average: 13.2'],
  },
  {
    id: 'counting',
    title: 'Counting',
    category: 'Standard methods',
    syllabusRefs: ['7.4'],
    source: src(`
// Counting: how many of six marks are passes (50 or more)
DECLARE Mark : INTEGER
DECLARE PassCount : INTEGER
DECLARE Index : INTEGER
PassCount ← 0
FOR Index ← 1 TO 6
    INPUT Mark
    IF Mark >= 50
      THEN
        PassCount ← PassCount + 1
    ENDIF
NEXT Index
OUTPUT PassCount, " out of 6 passed"
`),
    inputs: ['72', '45', '50', '38', '91', '49'],
    expectedOutput: ['3 out of 6 passed'],
  },
  {
    id: 'max-min-average',
    title: 'Maximum, minimum and average',
    category: 'Standard methods',
    syllabusRefs: ['7.4', '8.2'],
    source: src(`
// Maximum, minimum and average of a week of temperatures
DECLARE Temps : ARRAY[1:7] OF REAL
DECLARE Day : INTEGER
DECLARE Highest : REAL
DECLARE Lowest : REAL
DECLARE Total : REAL
FOR Day ← 1 TO 7
    INPUT Temps[Day]
NEXT Day
Highest ← Temps[1]
Lowest ← Temps[1]
Total ← 0
FOR Day ← 1 TO 7
    IF Temps[Day] > Highest
      THEN
        Highest ← Temps[Day]
    ENDIF
    IF Temps[Day] < Lowest
      THEN
        Lowest ← Temps[Day]
    ENDIF
    Total ← Total + Temps[Day]
NEXT Day
OUTPUT "Highest: ", Highest
OUTPUT "Lowest: ", Lowest
OUTPUT "Average: ", ROUND(Total / 7, 1)
`),
    inputs: ['12.5', '14', '9.5', '11', '15.5', '13', '10'],
    expectedOutput: ['Highest: 15.5', 'Lowest: 9.5', 'Average: 12.2'],
  },
  {
    id: 'linear-search',
    title: 'Linear search',
    category: 'Standard methods',
    syllabusRefs: ['7.4', '8.2'],
    source: src(`
// Linear search: find a name in a list
DECLARE Names : ARRAY[1:6] OF STRING
DECLARE SearchName : STRING
DECLARE Index : INTEGER
DECLARE Found : BOOLEAN
Names[1] ← "Amir"
Names[2] ← "Bea"
Names[3] ← "Chen"
Names[4] ← "Dara"
Names[5] ← "Eli"
Names[6] ← "Femi"
OUTPUT "Name to find:"
INPUT SearchName
Found ← FALSE
Index ← 1
WHILE Found = FALSE AND Index <= 6 DO
    IF Names[Index] = SearchName
      THEN
        Found ← TRUE
      ELSE
        Index ← Index + 1
    ENDIF
ENDWHILE
IF Found
  THEN
    OUTPUT SearchName, " found at position ", Index
  ELSE
    OUTPUT SearchName, " not found"
ENDIF
`),
    inputs: ['Dara'],
    expectedOutput: ['Name to find:', 'Dara found at position 4'],
  },
  {
    id: 'bubble-sort',
    title: 'Bubble sort',
    category: 'Standard methods',
    syllabusRefs: ['7.4', '8.2'],
    source: src(`
// Bubble sort, stopping early when a pass makes no swaps
DECLARE Numbers : ARRAY[1:6] OF INTEGER
DECLARE Top : INTEGER
DECLARE Index : INTEGER
DECLARE Temp : INTEGER
DECLARE Swapped : BOOLEAN
Numbers[1] ← 27
Numbers[2] ← 5
Numbers[3] ← 19
Numbers[4] ← 3
Numbers[5] ← 42
Numbers[6] ← 11
Top ← 5
REPEAT
    Swapped ← FALSE
    FOR Index ← 1 TO Top
        IF Numbers[Index] > Numbers[Index + 1]
          THEN
            Temp ← Numbers[Index]
            Numbers[Index] ← Numbers[Index + 1]
            Numbers[Index + 1] ← Temp
            Swapped ← TRUE
        ENDIF
    NEXT Index
    Top ← Top - 1
UNTIL NOT Swapped OR Top = 0
FOR Index ← 1 TO 6
    OUTPUT Numbers[Index]
NEXT Index
`),
    inputs: [],
    expectedOutput: ['3', '5', '11', '19', '27', '42'],
  },
  {
    id: 'validation',
    title: 'Validation with REPEAT … UNTIL',
    category: 'Basics',
    syllabusRefs: ['7.5(a)', '8.1'],
    source: src(`
// Range check: keep asking until the age is valid
DECLARE Age : INTEGER
REPEAT
    OUTPUT "Enter your age (11 to 18):"
    INPUT Age
    IF Age < 11 OR Age > 18
      THEN
        OUTPUT "Invalid: must be between 11 and 18"
    ENDIF
UNTIL Age >= 11 AND Age <= 18
OUTPUT "Age accepted: ", Age
`),
    inputs: ['9', '21', '15'],
    expectedOutput: [
      'Enter your age (11 to 18):',
      'Invalid: must be between 11 and 18',
      'Enter your age (11 to 18):',
      'Invalid: must be between 11 and 18',
      'Enter your age (11 to 18):',
      'Age accepted: 15',
    ],
  },
  {
    id: 'case-menu',
    title: 'CASE OF menu',
    category: 'Basics',
    syllabusRefs: ['8.1'],
    source: src(`
// CASE OF: choose an action from a menu
DECLARE Choice : CHAR
DECLARE Score : INTEGER
Score ← 10
OUTPUT "A = add 5, S = subtract 3, D = double"
INPUT Choice
CASE OF Choice
    'A' : Score ← Score + 5
    'S' : Score ← Score - 3
    'D' : Score ← Score * 2
    OTHERWISE : OUTPUT "Unknown choice"
ENDCASE
OUTPUT "Score is now ", Score
`),
    inputs: ['D'],
    expectedOutput: ['A = add 5, S = subtract 3, D = double', 'Score is now 20'],
  },
  {
    id: 'digit-sum',
    title: 'DIV and MOD with WHILE',
    category: 'Basics',
    syllabusRefs: ['8.1'],
    source: src(`
// DIV and MOD: add up the digits of a number
DECLARE Number : INTEGER
DECLARE DigitSum : INTEGER
OUTPUT "Enter a whole number:"
INPUT Number
DigitSum ← 0
WHILE Number > 0 DO
    DigitSum ← DigitSum + Number MOD 10
    Number ← Number DIV 10
ENDWHILE
OUTPUT "Sum of digits: ", DigitSum
`),
    inputs: ['4721'],
    expectedOutput: ['Enter a whole number:', 'Sum of digits: 14'],
  },
  {
    id: 'constants-round',
    title: 'Constants and ROUND',
    category: 'Basics',
    syllabusRefs: ['8.1'],
    source: src(`
// Constants and ROUND: calculate pay
CONSTANT HourlyRate ← 12.75
DECLARE Hours : REAL
DECLARE Pay : REAL
OUTPUT "Hours worked:"
INPUT Hours
Pay ← Hours * HourlyRate
OUTPUT "Pay: ", ROUND(Pay, 2)
`),
    inputs: ['7.5'],
    expectedOutput: ['Hours worked:', 'Pay: 95.63'],
  },
  {
    id: 'procedures-functions',
    title: 'Procedures and functions',
    category: 'Subroutines',
    syllabusRefs: ['8.1'],
    source: src(`
// Procedures and functions with parameters
FUNCTION Grade(Mark : INTEGER) RETURNS CHAR
    IF Mark >= 70
      THEN
        RETURN 'A'
      ELSE
        IF Mark >= 50
          THEN
            RETURN 'B'
          ELSE
            RETURN 'C'
        ENDIF
    ENDIF
ENDFUNCTION

FUNCTION Square(Number : INTEGER) RETURNS INTEGER
    RETURN Number * Number
ENDFUNCTION

PROCEDURE ShowResult(Name : STRING, Mark : INTEGER)
    OUTPUT Name, ": ", Mark, " (", Grade(Mark), ")"
ENDPROCEDURE

CALL ShowResult("Asha", 82)
CALL ShowResult("Ben", 55)
CALL ShowResult("Caz", 31)
OUTPUT "7 squared is ", Square(7)
`),
    inputs: [],
    expectedOutput: ['Asha: 82 (A)', 'Ben: 55 (B)', 'Caz: 31 (C)', '7 squared is 49'],
  },
  {
    id: 'strings',
    title: 'String handling',
    category: 'Strings',
    syllabusRefs: ['8.1'],
    source: src(`
// String handling: LENGTH, SUBSTRING, UCASE and LCASE
DECLARE Word : STRING
DECLARE Index : INTEGER
DECLARE Vowels : INTEGER
DECLARE Letter : STRING
OUTPUT "Enter a word:"
INPUT Word
OUTPUT "Length: ", LENGTH(Word)
OUTPUT "Upper case: ", UCASE(Word)
OUTPUT "First three letters: ", SUBSTRING(Word, 1, 3)
Vowels ← 0
FOR Index ← 1 TO LENGTH(Word)
    Letter ← LCASE(SUBSTRING(Word, Index, 1))
    IF Letter = "a" OR Letter = "e" OR Letter = "i" OR Letter = "o" OR Letter = "u"
      THEN
        Vowels ← Vowels + 1
    ENDIF
NEXT Index
OUTPUT "Vowels: ", Vowels
`),
    inputs: ['Pseudocode'],
    expectedOutput: ['Enter a word:', 'Length: 10', 'Upper case: PSEUDOCODE', 'First three letters: Pse', 'Vowels: 5'],
  },
  {
    id: 'two-d-array',
    title: 'Two-dimensional array',
    category: 'Arrays',
    syllabusRefs: ['8.2'],
    source: src(`
// Two-dimensional array: total each row of a table
DECLARE Sales : ARRAY[1:3, 1:4] OF INTEGER
DECLARE Row : INTEGER
DECLARE Column : INTEGER
DECLARE RowTotal : INTEGER
FOR Row ← 1 TO 3
    FOR Column ← 1 TO 4
        Sales[Row, Column] ← Row * Column
    NEXT Column
NEXT Row
FOR Row ← 1 TO 3
    RowTotal ← 0
    FOR Column ← 1 TO 4
        RowTotal ← RowTotal + Sales[Row, Column]
    NEXT Column
    OUTPUT "Row ", Row, " total: ", RowTotal
NEXT Row
`),
    inputs: [],
    expectedOutput: ['Row 1 total: 10', 'Row 2 total: 20', 'Row 3 total: 30'],
  },
  {
    id: 'files',
    title: 'Writing and reading a file',
    category: 'Files',
    syllabusRefs: ['8.3'],
    source: src(`
// File handling: write lines to a file, then read them back
DECLARE Line : STRING
DECLARE Count : INTEGER
OPENFILE "Shopping.txt" FOR WRITE
WRITEFILE "Shopping.txt", "Bread"
WRITEFILE "Shopping.txt", "Milk"
WRITEFILE "Shopping.txt", "Apples"
CLOSEFILE "Shopping.txt"
OPENFILE "Shopping.txt" FOR READ
FOR Count ← 1 TO 3
    READFILE "Shopping.txt", Line
    OUTPUT Count, ". ", Line
NEXT Count
CLOSEFILE "Shopping.txt"
`),
    inputs: [],
    expectedOutput: ['1. Bread', '2. Milk', '3. Apples'],
  },
  {
    id: 'read-scores-file',
    title: 'Reading numbers from a file',
    category: 'Files',
    syllabusRefs: ['8.3', '7.4'],
    source: src(`
// Read four scores from Scores.txt and find the highest
DECLARE Score : INTEGER
DECLARE Highest : INTEGER
DECLARE Count : INTEGER
OPENFILE "Scores.txt" FOR READ
READFILE "Scores.txt", Highest
FOR Count ← 2 TO 4
    READFILE "Scores.txt", Score
    IF Score > Highest
      THEN
        Highest ← Score
    ENDIF
NEXT Count
CLOSEFILE "Scores.txt"
OUTPUT "Highest score: ", Highest
`),
    inputs: [],
    files: { 'Scores.txt': ['64', '87', '72', '59'] },
    expectedOutput: ['Highest score: 87'],
  },
];
