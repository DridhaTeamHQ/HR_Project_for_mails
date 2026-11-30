// Shared (client + server) helpers for the internship letter portal.

/** What goes on the certificate. `date` is always the day the letter is generated. */
export type LetterDetails = {
  name: string;
  role: string;
  duration: string;
  date: string;
};

export type Recipient = {
  id: string;
  email: string;
  name: string;
  role: string;
  duration: string;
};

export type Defaults = {
  role: string;
  duration: string;
};

/** Letters are dated in Indian time, so a mail sent late at night isn't dated a day off. */
export const LETTER_TIME_ZONE = "Asia/Kolkata";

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

/** Today's date in the letter style, e.g. "31st Oct 2026" (Indian time). */
export function todayLetterDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: LETTER_TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${ordinal(Number(get("day")))} ${get("month").slice(0, 3)} ${get("year")}`;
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
  };
}

/** Replaces {{name}}, {{role}}, {{duration}}, {{date}}, {{email}} in a template. */
export function applyTemplate(template: string, r: Recipient, date: string) {
  const values: Record<string, string> = {
    name: r.name,
    role: r.role,
    duration: r.duration,
    date,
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
