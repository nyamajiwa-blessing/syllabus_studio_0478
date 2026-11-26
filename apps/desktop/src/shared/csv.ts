/**
 * CSV for spreadsheets. Fields are quoted when needed, and text that a
 * spreadsheet would treat as a formula (starting =, +, - or @) is prefixed
 * with an apostrophe, so a learner's name can't run as a formula.
 */
export function csvField(value: string | number): string {
  if (typeof value === 'number') return String(value);
  let v = value;
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

const BOM = String.fromCharCode(0xfeff);

/** Rows to CSV text, with a byte-order mark so Excel reads it as UTF-8. */
export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  return BOM + rows.map((r) => r.map(csvField).join(',')).join('\r\n') + '\r\n';
}
