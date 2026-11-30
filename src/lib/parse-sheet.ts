import { readSheet } from "read-excel-file/browser";

import { formatLetterDate, normaliseDateText, type Recipient } from "@/lib/letter-data";

type Cell = string | number | boolean | Date | null;

const COLUMN_MATCHERS: Record<"name" | "email" | "role" | "date" | "duration", RegExp> = {
  email: /e-?mail/i,
  name: /name/i,
  role: /role|designation|position|title/i,
  date: /date/i,
  duration: /duration|tenure|period|months/i,
};

function cellToString(cell: Cell): string {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date) return formatLetterDate(cell);
  return String(cell).trim();
}

function parseCsv(text: string): Cell[][] {
  const rows: Cell[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

let counter = 0;
export function newId() {
  counter += 1;
  return `r${Date.now().toString(36)}${counter}`;
}

/**
 * Reads an .xlsx or .csv file. The header row is found automatically (the first row
 * with an "Email" column); Name / Role / Date / Duration columns are optional.
 */
export async function parseStudentFile(file: File): Promise<Recipient[]> {
  const isCsv = file.name.toLowerCase().endsWith(".csv");
  const rows: Cell[][] = isCsv ? parseCsv(await file.text()) : ((await readSheet(file)) as Cell[][]);

  const headerIndex = rows.findIndex((r) => r.some((c) => typeof c === "string" && COLUMN_MATCHERS.email.test(c)));
  if (headerIndex === -1) {
    throw new Error('Could not find an "Email" column. Make sure the first row has headers like Name, Email, Role, Date.');
  }

  const header = rows[headerIndex].map((c) => cellToString(c));
  const col: Partial<Record<keyof typeof COLUMN_MATCHERS, number>> = {};
  // email first so "Email" isn't mistaken for name etc.
  (["email", "name", "role", "date", "duration"] as const).forEach((key) => {
    const idx = header.findIndex(
      (h, i) => COLUMN_MATCHERS[key].test(h) && !Object.values(col).includes(i),
    );
    if (idx !== -1) col[key] = idx;
  });

  const get = (r: Cell[], key: keyof typeof COLUMN_MATCHERS) =>
    col[key] === undefined ? "" : cellToString(r[col[key]!] ?? null);

  return rows
    .slice(headerIndex + 1)
    .map((r) => ({
      id: newId(),
      name: get(r, "name"),
      email: get(r, "email"),
      role: get(r, "role"),
      date: normaliseDateText(get(r, "date")),
      duration: get(r, "duration"),
    }))
    .filter((r) => r.name || r.email);
}
