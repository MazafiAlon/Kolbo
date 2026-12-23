// Turns an accounting list (Excel rows, or text pasted from Excel / CSV) into budget numbers with names.
// Used by the manager screen and by scripts/import-budgets.js.

export const BUDGET_RE = /^[\w-]{1,30}$/;
export const LABEL_MAX = 80;
const NUM_HEADER = /תקציב|budget/i;
const NAME_HEADER = /^\s*(שם|name)/i;
const isHeaderRow = row => (row || []).some(c => NUM_HEADER.test(String(c ?? '')));

/**
 * With a header row (a cell mentioning "תקציב" within the first 10 rows), the number and name columns are taken
 * from the headers ("מס' תקציב", "שם"), so other columns such as the ledger code are ignored. Without one,
 * the first column is the number and the rest of the row is the name.
 * Blank rows are ignored. A number that appears twice is kept once, with both names ("A / B").
 * @returns {{list: {num: string, label: string}[], skipped: number, duplicates: number}}
 */
export function budgetsFromRows(rows) {
  const clean = rows.map(r => Array.from(r || [], c => String(c ?? '').replace(/^\s*"|"\s*$/g, '').trim()));
  let start = 0, numCol = 0, nameCol = null; // null: name = the rest of the row
  const h = clean.slice(0, 10).findIndex(isHeaderRow);
  if (h >= 0) {
    start = h + 1;
    numCol = clean[h].findIndex(c => NUM_HEADER.test(c));
    nameCol = clean[h].findIndex(c => NAME_HEADER.test(c)); // -1: no names
  }

  const names = new Map();
  let skipped = 0, duplicates = 0;
  for (const r of clean.slice(start)) {
    if (!r.some(Boolean)) continue;
    const num = (r[numCol] || '').replace(/\.0+$/, ''); // 24.0 → 24
    if (!BUDGET_RE.test(num)) { skipped++; continue; }
    const label = nameCol === null ? r.filter((c, i) => i !== numCol && c).join(' ') : (r[nameCol] || '');
    if (names.has(num)) duplicates++; else names.set(num, []);
    if (label && !names.get(num).includes(label)) names.get(num).push(label);
  }
  const list = [...names].map(([num, ls]) => ({ num, label: ls.join(' / ').slice(0, LABEL_MAX) }));
  return { list, skipped, duplicates };
}

/** Text pasted from Excel (tab-separated) or a CSV file. */
export function budgetsFromText(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const sep = text.includes('\t') ? '\t' : /,|;/;
  return budgetsFromRows(lines.map(l => l.split(sep)));
}

/** Picks the first sheet with a budget-number header (or else the first sheet with data). */
export function budgetsFromWorkbook(sheets) {
  const sheet = sheets.find(s => s.rows.slice(0, 10).some(isHeaderRow)) || sheets.find(s => s.rows.some(r => r.some(Boolean)));
  if (!sheet) return { list: [], skipped: 0, duplicates: 0, sheet: null };
  return { ...budgetsFromRows(sheet.rows), sheet: sheet.name };
}
