import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { readXlsx } from '../../src/shared/xlsx.js';
import { budgetsFromRows, budgetsFromText, budgetsFromWorkbook } from '../../src/shared/budgets.js';

/** Builds a zip in memory: { name: text }. Odd-numbered entries are stored, the rest deflated, to cover both. */
function zip(files) {
  const local = [], central = [];
  let offset = 0;
  Object.entries(files).forEach(([name, text], i) => {
    const nameBytes = Buffer.from(name), raw = Buffer.from(text);
    const method = i % 2 ? 0 : 8, data = method ? deflateRawSync(raw) : raw;
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(method, 8);
    head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(nameBytes.length, 26);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(method, 10);
    dir.writeUInt32LE(data.length, 20); dir.writeUInt32LE(raw.length, 24); dir.writeUInt16LE(nameBytes.length, 28);
    dir.writeUInt32LE(offset, 42);
    local.push(head, nameBytes, data); central.push(dir, nameBytes);
    offset += 30 + nameBytes.length + data.length;
  });
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...local, cd, end]));
}

// Same layout as the accounting file: a title row, the header in row 2, a ledger-code column, a blank row,
// a number that appears twice, shared and inline strings, an XML entity and a cell with no value.
const workbook = zip({
  'xl/workbook.xml': '<workbook><sheets><sheet name="הערות" sheetId="1" r:id="rId1"/><sheet name="תושבים" sheetId="2" r:id="rId2"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
  'xl/sharedStrings.xml': '<sst><si><t>מס\' תקציב</t></si><si><t>שם</t></si><si><t>מספר חוז</t></si><si><r><t>משפחת </t></r><r><t xml:space="preserve">לוי</t></r></si><si><t>כהן &amp; בניו</t></si><si><t>רשימת חיובים</t></si><si><t>סכום לחיוב</t></si></sst>',
  'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>סתם הערה</t></is></c></row></sheetData></worksheet>',
  'xl/worksheets/sheet2.xml': `<worksheet><cols><col min="1" max="4"/></cols><sheetData>
    <row r="1"><c r="A1" t="s"><v>5</v></c></row>
    <row r="2"><c r="A2" t="s"><v>0</v></c><c r="B2" t="s"><v>1</v></c><c r="C2" t="s"><v>2</v></c><c r="D2" t="s"><v>6</v></c></row>
    <row r="3"><c r="A3"><v>6</v></c><c r="B3" t="s"><v>3</v></c><c r="C3"><v>1234500000</v></c><c r="D3"/></row>
    <row r="5"><c r="A5"><v>24</v></c><c r="B5" t="s"><v>4</v></c></row>
    <row r="6"><c r="A6"><v>24</v></c><c r="B6" t="inlineStr"><is><t>משפחת כץ</t></is></c></row>
    <row r="7"><c r="A7" t="inlineStr"><is><t>סה"כ</t></is></c></row>
    <row r="8"><c r="A8"><v>9002</v></c></row>
  </sheetData></worksheet>`.replace(/\s*\n\s*/g, '')
});

test('readXlsx reads sheet names, shared/inline strings, entities and column positions', async () => {
  const sheets = await readXlsx(workbook);
  assert.deepEqual(sheets.map(x => x.name), ['הערות', 'תושבים']);
  const rows = sheets[1].rows;
  assert.deepEqual(rows[1], ["מס' תקציב", 'שם', 'מספר חוז', 'סכום לחיוב']);
  assert.deepEqual(rows[2], ['6', 'משפחת לוי', '1234500000', '']);
  assert.deepEqual(rows[3], []); // blank row 4 keeps its place
  assert.equal(rows[4][1], 'כהן & בניו');
});

test('the budget list comes from the sheet with the header, by column name, with duplicates merged', async () => {
  const r = budgetsFromWorkbook(await readXlsx(workbook));
  assert.equal(r.sheet, 'תושבים');
  assert.deepEqual(r.list, [
    { num: '6', label: 'משפחת לוי' },
    { num: '24', label: 'כהן & בניו / משפחת כץ' },
    { num: '9002', label: '' }
  ]);
  assert.equal(r.duplicates, 1);
  assert.equal(r.skipped, 1); // the totals row
});

test('pasted text: tabs keep commas inside names; CSV and plain lists work; header lines are skipped', () => {
  assert.deepEqual(budgetsFromText('1042\tלוי, משה\n1187\tכהן\n').list,
    [{ num: '1042', label: 'לוי, משה' }, { num: '1187', label: 'כהן' }]);
  assert.deepEqual(budgetsFromText('﻿מספר תקציב,שם\n"501","דנה"\n502\n').list,
    [{ num: '501', label: 'דנה' }, { num: '502', label: '' }]);
  const r = budgetsFromText('מספר,שם\n77;אבי\nלא מספר!\n');
  assert.deepEqual(r.list, [{ num: '77', label: 'אבי' }]);
  assert.equal(r.skipped, 2);
});

test('numbers that Excel stored as 24.0 become 24, and long names are cut to fit', () => {
  const r = budgetsFromRows([['24.0', 'א'.repeat(200)]]);
  assert.equal(r.list[0].num, '24');
  assert.equal(r.list[0].label.length, 80);
});
