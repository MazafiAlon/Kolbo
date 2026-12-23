// A small .xlsx reader for the browser and Node 22, with no dependencies: sheet names and cell text.
// Enough for the lists that come from accounting. Formulas give their last calculated value; styles are ignored.

const td = new TextDecoder();
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

async function inflateRaw(data) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Opens a zip archive. Returns `read(name)`, which resolves to the file's text, or null if it isn't there. */
export function unzip(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 0xffff); i--) {
    if (u32(b, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip / xlsx file');

  const files = new Map();
  let p = u32(b, eocd + 16);
  for (let n = u16(b, eocd + 10); n > 0; n--) {
    if (u32(b, p) !== 0x02014b50) throw new Error('damaged zip directory');
    const nameLen = u16(b, p + 28);
    files.set(td.decode(b.subarray(p + 46, p + 46 + nameLen)),
      { method: u16(b, p + 10), size: u32(b, p + 20), offset: u32(b, p + 42) });
    p += 46 + nameLen + u16(b, p + 30) + u16(b, p + 32);
  }

  return async name => {
    const f = files.get(name);
    if (!f) return null;
    const start = f.offset + 30 + u16(b, f.offset + 26) + u16(b, f.offset + 28);
    const data = b.subarray(start, start + f.size);
    if (f.method === 0) return td.decode(data);
    if (f.method === 8) return td.decode(await inflateRaw(data));
    throw new Error(`unsupported zip compression (${f.method})`);
  };
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] !== '#' ? ENTITIES[e] ?? m : String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)));
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
/** Text of all <t> runs, skipping phonetic hints. */
const runText = xml => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
  .map(m => unxml(m[1])).join('');
const colIndex = ref => [...ref.replace(/\d+$/, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

/**
 * Reads every worksheet of an .xlsx file.
 * @returns {Promise<{name: string, rows: string[][]}[]>} rows[i][j] is the text of row i+1, column j+1 ('' when empty).
 */
export async function readXlsx(bytes) {
  const read = unzip(bytes);
  const workbook = await read('xl/workbook.xml');
  if (!workbook) throw new Error('not an Excel (.xlsx) file');
  const rels = (await read('xl/_rels/workbook.xml.rels')) || '';
  const targets = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map(([t]) => [attr(t, 'Id'), attr(t, 'Target')]));
  const shared = [...((await read('xl/sharedStrings.xml')) || '').matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map(m => runText(m[1]));

  const sheets = [];
  for (const [tag] of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const target = targets.get(attr(tag, 'r:id'));
    if (!target) continue;
    const xml = await read(target.startsWith('/') ? target.slice(1) : 'xl/' + target);
    if (!xml) continue;
    const rows = [];
    for (const [, rowAttrs, body] of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const r = Number(attr(rowAttrs, 'r')) - 1 || rows.length;
      const cells = [];
      for (const [, cellAttrs, inner = ''] of (body || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(cellAttrs, 'r');
        const type = attr(cellAttrs, 't');
        const v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        const text = type === 's' ? shared[Number(v)] ?? ''
          : type === 'inlineStr' ? runText(inner)
          : type === 'b' ? (v === '1' ? 'TRUE' : 'FALSE')
          : unxml(v ?? '');
        cells[ref ? colIndex(ref) : cells.length] = text;
      }
      rows[r] = Array.from(cells, c => c ?? '');
    }
    sheets.push({ name: unxml(attr(tag, 'name') || ''), rows: Array.from(rows, r => r ?? []) });
  }
  return sheets;
}
