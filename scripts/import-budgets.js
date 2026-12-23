// Imports budget numbers (and names) from the accounting Excel file, or from a CSV.
// Usage: npm run import-budgets -- <file.xlsx|file.csv> [--replace] [--dry-run]
//   --replace   numbers that are not in the file are disabled (never deleted)
//   --dry-run   only show what would change
// The manager can do the same from the app: ניהול ← מספרי תקציב ← ייבוא.
import { readFile } from 'node:fs/promises';
import { config } from '../src/backend/config.js';
import { openDb } from '../src/backend/db/index.js';
import { readXlsx } from '../src/shared/xlsx.js';
import { budgetsFromText, budgetsFromWorkbook } from '../src/shared/budgets.js';

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
const replace = args.includes('--replace'), dryRun = args.includes('--dry-run');
if (!file) {
  console.error('Usage: npm run import-budgets -- <file.xlsx|file.csv> [--replace] [--dry-run]');
  process.exit(1);
}

const bytes = await readFile(file);
let result;
if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
  result = budgetsFromWorkbook(await readXlsx(bytes));
} else {
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { text = new TextDecoder('windows-1255').decode(bytes); }
  result = budgetsFromText(text);
}
const { list, skipped, duplicates, sheet } = result;
if (!list.length) { console.error('No budget numbers found.'); process.exit(1); }

const db = openDb(config.dbPath);
const known = new Map(db.budgets().map(b => [b.num, b]));
const inFile = new Set(list.map(b => b.num));
const added = list.filter(b => !known.has(b.num)).length;
const reactivated = list.filter(b => known.get(b.num)?.active === false).length;
const disabled = replace ? [...known.values()].filter(b => b.active && !inFile.has(b.num)).length : 0;

console.log([
  `${sheet ? `Sheet "${sheet}": ` : ''}${list.length} budget numbers (${list.filter(b => b.label).length} with a name)`,
  duplicates && `${duplicates} repeated rows merged`,
  skipped && `${skipped} rows skipped (no valid number)`
].filter(Boolean).join(', '));
console.log(`Database ${config.dbPath}: ${added} new, ${list.length - added} already there${reactivated ? ` (${reactivated} re-enabled)` : ''}` +
  (replace ? `, ${disabled} not in the file will be disabled` : ''));

if (dryRun) console.log('Dry run: nothing saved.');
else { db.importBudgets(list, replace); console.log('Imported.'); }
db.close();
