// Shared (client + server) helpers for the internship letter portal.

export type LetterDetails = {
  name: string;
  role: string;
  duration: string;
  date: string;
};

export type Recipient = LetterDetails & {
  id: string;
  email: string;
};

export type Defaults = {
  /** ISO date (yyyy-mm-dd) from the date picker */
  date: string;
  role: string;
  duration: string;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function ordinal(n: number) {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/** Formats a date the way the letter shows it: "31st Oct 2026". */
export function formatLetterDate(date: Date) {
  return `${ordinal(date.getDate())} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** Converts a yyyy-mm-dd string (from <input type="date">) to the letter format. */
export function formatIsoDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return formatLetterDate(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

const MONTH_INDEX: Record<string, number> = Object.fromEntries(
  ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].map((m, i) => [m, i]),
);

function validDate(y: number, m: number, d: number) {
  const date = new Date(y, m, d);
  return date.getFullYear() === y && date.getMonth() === m && date.getDate() === d ? date : null;
}

/**
 * Understands the date styles HR sheets usually contain:
 * "31st Oct 2026", "31 October 2026", "2026-10-31", "31/10/2026", "31-10-2026", "31.10.2026".
 * Slash/dash dates are read as day-month-year (Indian format).
 */
export function parseLetterDate(text: string): Date | null {
  const t = text.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return validDate(+m[1], +m[2] - 1, +m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  if (m) return validDate(+m[3], +m[2] - 1, +m[1]);
  m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/i.exec(t);
  if (m && m[2].toLowerCase() in MONTH_INDEX) return validDate(+m[3], MONTH_INDEX[m[2].toLowerCase()], +m[1]);
  return null;
}

export function toIso(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Normalises any recognised date to the letter style; leaves unknown text untouched. */
export function normaliseDateText(text: string) {
  const d = parseLetterDate(text);
  return d ? formatLetterDate(d) : text.trim();
}

export function todayIso() {
  return toIso(new Date());
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function isValidEmail(email: string) {
  return EMAIL_RE.test(email.trim());
}

/** Fills blank per-student fields with the batch defaults. */
export function resolveRecipient(r: Recipient, defaults: Defaults): Recipient {
  return {
    ...r,
    name: r.name.trim(),
    email: r.email.trim(),
    role: (r.role.trim() || defaults.role.trim()).replace(/\.+$/, ""),
    duration: r.duration.trim() || defaults.duration.trim(),
    date: r.date.trim() || formatIsoDate(defaults.date),
  };
}

/** Replaces {{name}}, {{role}}, {{duration}}, {{date}}, {{email}} in a template. */
export function applyTemplate(template: string, r: Recipient) {
  const values: Record<string, string> = {
    name: r.name,
    role: r.role,
    duration: r.duration,
    date: r.date,
    email: r.email,
  };
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) =>
    key.toLowerCase() in values ? values[key.toLowerCase()] : match,
  );
}

export function missingFields(r: Recipient): string[] {
  const missing: string[] = [];
  if (!r.name) missing.push("name");
  if (!r.email) missing.push("email");
  else if (!isValidEmail(r.email)) missing.push("valid email");
  if (!r.role) missing.push("role");
  if (!r.duration) missing.push("duration");
  if (!r.date) missing.push("date");
  else if (!parseLetterDate(r.date)) missing.push("valid date");
  return missing;
}

export const DEFAULT_SUBJECT = "Internship Completion Certificate - Dridha Technologies";

export const DEFAULT_BODY = `Dear {{name}},

Congratulations on successfully completing your internship as a {{role}} with Dridha Technologies Pvt. Ltd.

Please find your Internship Completion Certificate attached to this email.

We thank you for your contributions and wish you all the best in your future endeavours.

Regards,
HR Team
Dridha Technologies Pvt. Ltd`;
