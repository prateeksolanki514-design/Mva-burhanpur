import zlib from 'node:zlib';
import * as XLSX from 'xlsx';

export interface ParsedAttendanceRow {
  date: string;
  status: 'Present' | 'Absent' | 'Late' | 'Excused' | 'Holiday';
  note: string;
}

export interface ParsedClassAttendanceRow extends ParsedAttendanceRow {
  studentKey: string;
}

export interface AttendanceImportResult<T = ParsedAttendanceRow> {
  rows: T[];
  skipped: number;
  errors: string[];
  format: string;
  dateRange?: { from: string; to: string } | null;
}

const VALID_STATUSES = ['Present', 'Absent', 'Late', 'Excused', 'Holiday'] as const;

function decodeXml(input: string): string {
  return input
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)));
}

function colIndexFromRef(ref: string): number {
  const letters = (ref.match(/^[A-Za-z]+/) || [''])[0].toUpperCase();
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return Math.max(0, n - 1);
}

const pad2 = (n: number) => String(n).padStart(2, '0');

function normalizeDate(raw: string): string | null {
  const v = String(raw || '').trim().replace(/^'+/, '');
  if (!v) return null;

  // Excel serial number (e.g. 46387 = 2026-12-31).
  if (/^\d{4,6}(\.\d+)?$/.test(v)) {
    const serial = Number(v);
    if (serial > 20000 && serial < 80000) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
      return d.toISOString().slice(0, 10);
    }
  }

  // YYYY-MM-DD / YYYY/MM/DD (optionally with a time part).
  let m = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (m) {
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${m[1]}-${pad2(month)}-${pad2(day)}`;
  }

  // DD/MM/YYYY, MM/DD/YYYY, and 2-digit years (Excel short date formats).
  m = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[T\s].*)?$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const day = a > 12 ? a : b > 12 ? b : a;
    const month = a > 12 ? b : b > 12 ? a : b;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    let year = Number(m[3]);
    if (m[3].length === 2) year += year > 70 ? 1900 : 2000;
    return `${year}-${pad2(month)}-${pad2(day)}`;
  }

  // Month-name formats such as "31 Dec 2026". Use local components so a
  // date-only string is not shifted by the server's timezone.
  const parsed = new Date(v);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
  }
  return null;
}

function normalizeStatus(raw: string): ParsedAttendanceRow['status'] | null {
  const v = String(raw || '').trim().toLowerCase().replace(/[._-]+/g, ' ');
  const map: Record<string, ParsedAttendanceRow['status']> = {
    p: 'Present', pr: 'Present', present: 'Present', presents: 'Present',
    yes: 'Present', y: 'Present', '1': 'Present', true: 'Present', t: 'Present',
    '✓': 'Present', '✔': 'Present', attended: 'Present', 'p/a': 'Present',
    a: 'Absent', ab: 'Absent', absent: 'Absent', no: 'Absent', n: 'Absent',
    '0': 'Absent', false: 'Absent', f: 'Absent', '✗': 'Absent', '✘': 'Absent',
    x: 'Absent', notpresent: 'Absent',
    l: 'Late', late: 'Late', tardy: 'Late', 'late arrival': 'Late',
    e: 'Excused', excused: 'Excused', leave: 'Excused', 'on leave': 'Excused',
    medical: 'Excused', od: 'Excused', 'on duty': 'Excused', approved: 'Excused',
    h: 'Holiday', holiday: 'Holiday', off: 'Holiday',
  };
  if (map[v]) return map[v];
  return VALID_STATUSES.find((s) => s.toLowerCase() === v) || null;
}

function columnsFor(header: string[], includeStudent: boolean) {
  const norm = header.map((c) => String(c || '').trim().toLowerCase());
  const find = (re: RegExp, exclude: number[] = [], fallback = -1) => {
    const i = norm.findIndex((c, idx) => !exclude.includes(idx) && re.test(c));
    return i >= 0 ? i : fallback;
  };
  // Date must be resolved first so a column such as "Attendance Date" is not
  // mistaken for the status column (both contain the word "attendance").
  const dateCol = find(/date|day/, [], includeStudent ? 1 : 0);
  const isDateLike = (idx: number) => idx === dateCol || /date|day/.test(norm[idx] || '');

  const studentCol = includeStudent
    ? (() => {
        const idRe = /student\s*(id|code|no|number)|school\s*id|schoolid|lms|admission|roll|username|s\.?id/i;
        const byId = norm.findIndex((c, idx) => !isDateLike(idx) && idRe.test(c));
        return byId >= 0 ? byId : find(/student|name/i, [dateCol], 0);
      })()
    : -1;

  const statusCol = (() => {
    const statusRe = /status|attendance|present|absent/i;
    const i = norm.findIndex(
      (c, idx) => !isDateLike(idx) && idx !== studentCol && statusRe.test(c)
    );
    return i >= 0 ? i : find(statusRe, [dateCol, studentCol], includeStudent ? 2 : 1);
  })();

  const noteCol = find(/note|remark|comment|reason/i, [dateCol, studentCol, statusCol], includeStudent ? 3 : 2);

  return includeStudent
    ? { studentCol, dateCol, statusCol, noteCol }
    : { dateCol, statusCol, noteCol };
}

function findHeaderRow(rows: string[][], includeStudent: boolean): number {
  const first = rows[0] || [];
  const hasDate = first.some((c) => /date|day/i.test(c));
  const hasStatus = first.some((c) => /status|attendance|present/i.test(c));
  const hasStudent = !includeStudent || first.some((c) => /student|school\s?id|lms|admission|roll|username|name|s\.?id/i.test(c));
  return hasDate && hasStatus && hasStudent ? 0 : -1;
}

function buildResult<T extends ParsedAttendanceRow>(
  rows: string[][],
  includeStudent: boolean
): AttendanceImportResult<T> {
  const headerIdx = findHeaderRow(rows, includeStudent);
  const cols = columnsFor(headerIdx >= 0 ? rows[headerIdx] : [], includeStudent);
  const out: T[] = [];
  const errors: string[] = [];
  let skipped = 0;
  const start = headerIdx >= 0 ? headerIdx + 1 : 0;

  for (let i = start; i < rows.length; i++) {
    const row = rows[i];
    if (!row.some((c) => String(c || '').trim())) continue;
    const date = normalizeDate(String(row[cols.dateCol] || ''));
    const status = normalizeStatus(String(row[cols.statusCol] || ''));
    const note = String(row[cols.noteCol] || '').trim();
    let studentKey = '';
    if (includeStudent) {
      studentKey = String((row as any)[(cols as any).studentCol] || '').trim();
      if (!studentKey) {
        skipped++;
        errors.push(`Row ${i + 1}: missing student identifier`);
        continue;
      }
    }
    if (!date) {
      skipped++;
      errors.push(`Row ${i + 1}: invalid date "${row[cols.dateCol] || ''}"`);
      continue;
    }
    if (!status) {
      skipped++;
      errors.push(`Row ${i + 1}: invalid status "${row[cols.statusCol] || ''}"`);
      continue;
    }
    out.push({ ...(includeStudent ? { studentKey } : {}), date, status, note } as T);
  }

  const dates = Array.from(new Set(out.map((r) => r.date))).sort();
  return {
    rows: out,
    skipped,
    errors: errors.slice(0, 20),
    format: 'TABULAR',
    dateRange: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null,
  };
}

function splitDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.replace(/\r$/, ''));
  rows.push(row);
  return rows;
}

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  dataOffset: number;
}

function readZipEntries(buf: Buffer): Map<string, ZipEntry> {
  const entries = new Map<string, ZipEntry>();
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('The workbook is not a valid XLSX file.');

  const count = buf.readUInt16LE(eocd + 10);
  let pos = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== 0x02014b50) break;
    const method = buf.readUInt16LE(pos + 10);
    const compressedSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOffset = buf.readUInt32LE(pos + 42);
    const name = buf.toString('utf8', pos + 46, pos + 46 + nameLen);
    entries.set(name, { name, method, compressedSize, dataOffset: localOffset });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function entryContent(buf: Buffer, entry: ZipEntry): Buffer {
  if (buf.readUInt32LE(entry.dataOffset) !== 0x04034b50) throw new Error('Corrupt workbook entry.');
  const nameLen = buf.readUInt16LE(entry.dataOffset + 26);
  const extraLen = buf.readUInt16LE(entry.dataOffset + 28);
  const start = entry.dataOffset + 30 + nameLen + extraLen;
  const raw = buf.subarray(start, start + entry.compressedSize);
  return entry.method === 8 ? zlib.inflateRawSync(raw) : raw;
}

function readXlsxGrid(buf: Buffer): string[][] {
  const entries = readZipEntries(buf);
  const shared: string[] = [];
  const sharedEntry = entries.get('xl/sharedStrings.xml');
  if (sharedEntry) {
    const xml = entryContent(buf, sharedEntry).toString('utf8');
    for (const m of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
      const parts = Array.from(m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)).map((t) => t[1]);
      shared.push(decodeXml(parts.join('')));
    }
  }
  const sheetName = Array.from(entries.keys()).find((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  if (!sheetName) throw new Error('No worksheet found in the workbook.');
  const sheetXml = entryContent(buf, entries.get(sheetName)!).toString('utf8');
  const grid: string[][] = [];

  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cellMatch[1] || '';
      const body = cellMatch[2] || '';
      const col = colIndexFromRef((attrs.match(/r="([A-Za-z]+\d+)"/) || [])[1] || '');
      const type = (attrs.match(/t="([^"]+)"/) || [])[1] || '';
      let value = '';
      if (type === 'inlineStr') {
        value = Array.from(body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)).map((t) => t[1]).join('');
      } else {
        const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || '';
        value = type === 's' ? shared[Number(v)] || '' : v;
      }
      cells[col] = decodeXml(String(value));
    }
    grid.push(cells);
  }
  return grid;
}

function decodeText(buf: Buffer): string {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return buf.toString('utf16le').replace(/^\uFEFF/, '');
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    const swapped = Buffer.from(buf);
    for (let i = 0; i + 1 < swapped.length; i += 2) {
      const t = swapped[i];
      swapped[i] = swapped[i + 1];
      swapped[i + 1] = t;
    }
    return swapped.toString('utf16le').replace(/^\uFEFF/, '');
  }
  return buf.toString('utf8').replace(/^\uFEFF/, '');
}

function readHtmlGrid(text: string): string[][] | null {
  if (!/<table[\s>]/i.test(text)) return null;
  const rows: string[][] = [];
  for (const tr of text.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells: string[] = [];
    for (const td of tr[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)) {
      cells.push(decodeXml(td[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim());
    }
    if (cells.some(Boolean)) rows.push(cells);
  }
  return rows.length ? rows : null;
}

function readWorkbookGrid(buf: Buffer): string[][] {
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) throw new Error('The workbook has no worksheets.');
  const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, raw: true, defval: '' });
  return rows.map((row) =>
    row.map((cell) => {
      if (cell instanceof Date) {
        return `${cell.getFullYear()}-${pad2(cell.getMonth() + 1)}-${pad2(cell.getDate())}`;
      }
      return cell == null ? '' : String(cell);
    })
  );
}

function readGrid(buffer: Buffer, fileName: string): { grid: string[][]; format: string } {
  const lower = fileName.toLowerCase();
  if (/\.(csv|tsv|txt)$/.test(lower)) {
    const text = decodeText(buffer);
    const firstLine = text.split('\n')[0] || '';
    const delimiter = firstLine.includes('\t')
      ? '\t'
      : firstLine.includes(';') && !firstLine.includes(',')
        ? ';'
        : ',';
    return { grid: splitDelimited(text, delimiter), format: lower.endsWith('.tsv') || delimiter === '\t' ? 'TSV' : 'CSV' };
  }
  if (/\.(xlsx|xlsm)$/.test(lower)) return { grid: readXlsxGrid(buffer), format: 'XLSX' };
  if (/\.(xls|ods|xlsb)$/.test(lower)) {
    try {
      return { grid: readWorkbookGrid(buffer), format: lower.split('.').pop()!.toUpperCase() };
    } catch {
      // Some school systems export an HTML table with an .xls extension.
      const html = readHtmlGrid(decodeText(buffer));
      if (html) return { grid: html, format: 'HTML' };
      throw new Error(
        'The spreadsheet could not be read. Re-save it as .xlsx or .csv and upload again.'
      );
    }
  }
  const text = decodeText(buffer);
  const html = readHtmlGrid(text);
  if (html) return { grid: html, format: 'HTML' };
  try {
    return { grid: splitDelimited(text, ','), format: 'CSV' };
  } catch {
    try {
      return { grid: readXlsxGrid(buffer), format: 'XLSX' };
    } catch {
      try {
        return { grid: readWorkbookGrid(buffer), format: 'WORKBOOK' };
      } catch {
        throw new Error(
          'Unsupported file type. Upload a CSV, TSV, XLSX, XLS, ODS or XLSB file with the required columns.'
        );
      }
    }
  }
}

export function parseAttendanceFile(buffer: Buffer, fileName: string): AttendanceImportResult<ParsedAttendanceRow> {
  const { grid, format } = readGrid(buffer, fileName);
  const result = buildResult<ParsedAttendanceRow>(grid, false);
  result.format = format;
  return result;
}

export function parseClassAttendanceFile(buffer: Buffer, fileName: string): AttendanceImportResult<ParsedClassAttendanceRow> {
  const { grid, format } = readGrid(buffer, fileName);
  const result = buildResult<ParsedClassAttendanceRow>(grid, true);
  result.format = format;
  return result;
}
