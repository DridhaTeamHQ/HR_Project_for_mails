"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  Loader2,
  LogOut,
  Mail,
  Plus,
  RotateCcw,
  Send,
  Square,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_BODY,
  DEFAULT_SUBJECT,
  formatIsoDate,
  missingFields,
  parseLetterDate,
  toIso,
  resolveRecipient,
  todayIso,
  type Defaults,
  type Recipient,
} from "@/lib/letter-data";
import { newId, parseStudentFile } from "@/lib/parse-sheet";

type Status = { state: "idle" | "sending" | "sent" | "failed"; message?: string };
type MailStatus = { configured: boolean; from: string; fromName: string } | null;

const SEND_GAP_MS = 1200; // pause between emails to stay well inside Gmail rate limits
const STORAGE_KEY = "hr-portal-settings-v1";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Saved = { subject?: string; body?: string; defaults?: Partial<Defaults> };

function readSaved(): Saved {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

const noopSubscribe = () => () => {};

/** Renders only in the browser (the portal relies on localStorage and today's date). */
export function MailPortal() {
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  return isClient ? <Portal /> : null;
}

function Portal() {
  const [saved] = useState(readSaved);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [statuses, setStatuses] = useState<Record<string, Status>>({});
  const [defaults, setDefaults] = useState<Defaults>({
    date: todayIso(),
    role: saved.defaults?.role ?? "",
    duration: saved.defaults?.duration ?? "3 months",
  });
  const [subject, setSubject] = useState(saved.subject || DEFAULT_SUBJECT);
  const [body, setBody] = useState(saved.body || DEFAULT_BODY);
  const [fileName, setFileName] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [mailStatus, setMailStatus] = useState<MailStatus>(null);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [testState, setTestState] = useState<Status>({ state: "idle" });
  const stopRef = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Which mailbox the server will send from
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then(setMailStatus)
      .catch(() => setMailStatus({ configured: false, from: "", fromName: "" }));
  }, []);

  // Remember the email text and common details between visits
  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ subject, body, defaults: { role: defaults.role, duration: defaults.duration } }),
    );
  }, [subject, body, defaults.role, defaults.duration]);

  const resolved = useMemo(() => recipients.map((r) => resolveRecipient(r, defaults)), [recipients, defaults]);

  // Rows whose email already appeared earlier in the list — these are skipped when sending.
  const duplicateIds = useMemo(() => {
    const seen = new Set<string>();
    const dups = new Set<string>();
    resolved.forEach((r) => {
      const key = r.email.toLowerCase();
      if (!key) return;
      if (seen.has(key)) dups.add(r.id);
      else seen.add(key);
    });
    return dups;
  }, [resolved]);

  const counts = useMemo(() => {
    let ready = 0,
      invalid = 0,
      skipped = 0,
      sent = 0,
      failed = 0;
    resolved.forEach((r) => {
      const s = statuses[r.id]?.state;
      if (s === "sent") sent++;
      else if (s === "failed") failed++;
      if (missingFields(r).length) invalid++;
      else if (duplicateIds.has(r.id)) skipped++;
      else if (s !== "sent") ready++;
    });
    return { total: resolved.length, ready, invalid, skipped, sent, failed };
  }, [resolved, statuses, duplicateIds]);

  async function handleFile(file: File) {
    setUploadError("");
    try {
      const rows = await parseStudentFile(file);
      if (!rows.length) throw new Error("No student rows found in the file.");
      setRecipients(rows);
      setStatuses({});
      setFileName(`${file.name} · ${rows.length} students`);
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Could not read the file.");
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function updateRow(id: string, field: keyof Recipient, value: string) {
    setRecipients((rows) => rows.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
    setStatuses((s) => (s[id]?.state === "failed" ? { ...s, [id]: { state: "idle" } } : s));
  }

  function addRow() {
    setRecipients((rows) => [...rows, { id: newId(), name: "", email: "", role: "", date: "", duration: "" }]);
  }

  function removeRow(id: string) {
    setRecipients((rows) => rows.filter((r) => r.id !== id));
  }

  async function preview(r: Recipient) {
    const win = window.open("", "_blank");
    const res = await fetch("/api/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(r),
    });
    const url = URL.createObjectURL(await res.blob());
    if (win) win.location.href = url;
    else window.open(url, "_blank");
  }

  async function sendOne(r: Recipient, overrideTo?: "self"): Promise<Status> {
    try {
      const res = await fetch("/api/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient: r, subject, body, overrideTo }),
      });
      const data = await res.json();
      return data.ok ? { state: "sent", message: data.to } : { state: "failed", message: data.error };
    } catch (e) {
      return { state: "failed", message: e instanceof Error ? e.message : "Network error" };
    }
  }

  async function sendTest() {
    const sample = resolved.find((r) => !missingFields(r).length) ?? resolveRecipient(
      { id: "test", name: "Test Student", email: mailStatus?.from || "test@example.com", role: "", duration: "", date: "" },
      defaults,
    );
    setTestState({ state: "sending" });
    setTestState(await sendOne(sample, "self"));
  }

  async function sendAll(onlyFailed = false) {
    setConfirming(false);
    setSending(true);
    stopRef.current = false;
    const queue = resolved.filter((r) => {
      const s = statuses[r.id]?.state;
      if (missingFields(r).length || duplicateIds.has(r.id) || s === "sent") return false;
      return onlyFailed ? s === "failed" : true;
    });
    for (let i = 0; i < queue.length; i++) {
      if (stopRef.current) break;
      const r = queue[i];
      setStatuses((s) => ({ ...s, [r.id]: { state: "sending" } }));
      const result = await sendOne(r);
      setStatuses((s) => ({ ...s, [r.id]: result }));
      if (i < queue.length - 1 && !stopRef.current) await sleep(SEND_GAP_MS);
    }
    setSending(false);
  }

  const progressDone = counts.sent + counts.failed;
  const progressTotal = counts.sent + counts.failed + counts.ready;

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Internship Completion Letters</h1>
          <p className="text-sm text-muted-foreground">
            Upload the student sheet, check the details, and email each student their certificate as a PDF.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SenderBadge status={mailStatus} />
          <form action="/logout" method="post">
            <Button type="submit" variant="outline" size="sm" disabled={sending} title="Sign out">
              <LogOut /> Logout
            </Button>
          </form>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Left column: settings */}
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>1. Upload students</CardTitle>
              <CardDescription>Excel (.xlsx) or CSV with columns Name, Email, and optionally Role, Date.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <input
                ref={fileInput}
                type="file"
                accept=".xlsx,.csv"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
              />
              <Button variant="outline" onClick={() => fileInput.current?.click()} disabled={sending}>
                <Upload /> Choose file
              </Button>
              {fileName && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <FileSpreadsheet className="size-4 text-primary" /> {fileName}
                </p>
              )}
              {uploadError && <p className="text-sm text-destructive">{uploadError}</p>}
              <a href="/sample-students.csv" download className="text-sm text-primary hover:underline">
                Download sample sheet
              </a>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>2. Common details</CardTitle>
              <CardDescription>Used for any student whose row leaves the field blank.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Field label="Letter date">
                <Input
                  type="date"
                  value={defaults.date}
                  onChange={(e) => setDefaults({ ...defaults, date: e.target.value })}
                />
                <span className="text-xs text-muted-foreground">Shows as “{formatIsoDate(defaults.date)}”</span>
              </Field>
              <Field label="Role">
                <Input
                  placeholder="e.g. Marketing Intern"
                  value={defaults.role}
                  onChange={(e) => setDefaults({ ...defaults, role: e.target.value })}
                />
              </Field>
              <Field label="Duration">
                <Input
                  placeholder="e.g. 3 months"
                  value={defaults.duration}
                  onChange={(e) => setDefaults({ ...defaults, duration: e.target.value })}
                />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>3. Email message</CardTitle>
              <CardDescription>
                Placeholders: <Code>{"{{name}}"}</Code> <Code>{"{{role}}"}</Code> <Code>{"{{duration}}"}</Code>{" "}
                <Code>{"{{date}}"}</Code>
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Field label="Subject">
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
              </Field>
              <Field label="Message">
                <Textarea rows={12} value={body} onChange={(e) => setBody(e.target.value)} className="font-mono text-xs" />
              </Field>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={sendTest}
                  disabled={!mailStatus?.configured || testState.state === "sending" || sending}
                >
                  {testState.state === "sending" ? <Loader2 className="animate-spin" /> : <Mail />}
                  Send test to me
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSubject(DEFAULT_SUBJECT);
                    setBody(DEFAULT_BODY);
                  }}
                >
                  <RotateCcw /> Reset text
                </Button>
              </div>
              {testState.state === "sent" && (
                <p className="text-sm text-primary">Test sent to {testState.message}. Check the inbox.</p>
              )}
              {testState.state === "failed" && <p className="text-sm text-destructive">{testState.message}</p>}
            </CardContent>
          </Card>
        </div>

        {/* Right column: recipients */}
        <Card className="min-w-0">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
            <div>
              <CardTitle>4. Review & send</CardTitle>
              <CardDescription>
                {counts.total} students · {counts.ready} ready · {counts.sent} sent
                {counts.failed > 0 && <span className="text-destructive"> · {counts.failed} failed</span>}
                {counts.invalid > 0 && <span className="text-destructive"> · {counts.invalid} need fixing</span>}
                {counts.skipped > 0 && <span> · {counts.skipped} duplicate (skipped)</span>}
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={addRow} disabled={sending}>
              <Plus /> Add student
            </Button>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {recipients.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed py-20 text-center">
                <FileSpreadsheet className="size-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Upload the student sheet to see the list here.</p>
              </div>
            ) : (
              <div className="max-h-[62vh] overflow-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-card text-left text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th className="w-10 px-3 py-2 font-medium">#</th>
                      <th className="px-2 py-2 font-medium">Name</th>
                      <th className="px-2 py-2 font-medium">Email</th>
                      <th className="px-2 py-2 font-medium">Role</th>
                      <th className="px-2 py-2 font-medium">Date</th>
                      <th className="px-2 py-2 font-medium">Duration</th>
                      <th className="px-2 py-2 font-medium">Status</th>
                      <th className="w-20 px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {recipients.map((r, i) => {
                      const res = resolved[i];
                      const missing = missingFields(res);
                      const dup = duplicateIds.has(r.id);
                      const status = statuses[r.id] ?? { state: "idle" };
                      const locked = sending || status.state === "sent";
                      return (
                        <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                          <td className="px-3 py-1.5 text-xs text-muted-foreground">{i + 1}</td>
                          <Cell value={r.name} onChange={(v) => updateRow(r.id, "name", v)} disabled={locked} invalid={!res.name} />
                          <Cell
                            value={r.email}
                            onChange={(v) => updateRow(r.id, "email", v)}
                            disabled={locked}
                            invalid={missing.includes("email") || missing.includes("valid email")}
                            wide
                          />
                          <Cell
                            value={r.role}
                            placeholder={res.role}
                            onChange={(v) => updateRow(r.id, "role", v)}
                            disabled={locked}
                            invalid={!res.role}
                          />
                          <DateCell
                            value={r.date}
                            fallbackIso={defaults.date}
                            onChange={(v) => updateRow(r.id, "date", v)}
                            disabled={locked}
                          />
                          <Cell
                            value={r.duration}
                            placeholder={res.duration}
                            onChange={(v) => updateRow(r.id, "duration", v)}
                            disabled={locked}
                            invalid={!res.duration}
                          />
                          <td className="px-2 py-1.5">
                            <StatusPill status={status} missing={missing} duplicate={dup} />
                          </td>
                          <td className="px-2 py-1.5">
                            <div className="flex justify-end gap-1">
                              <Button variant="ghost" size="icon-sm" title="Preview letter" onClick={() => preview(res)}>
                                <Eye />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title="Remove"
                                onClick={() => removeRow(r.id)}
                                disabled={sending}
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {recipients.length > 0 && (
              <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-4">
                {(sending || progressDone > 0) && (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>{sending ? "Sending…" : "Progress"}</span>
                      <span>
                        {progressDone} / {progressTotal}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full bg-primary transition-all"
                        style={{ width: `${progressTotal ? (progressDone / progressTotal) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {!mailStatus?.configured && mailStatus && (
                    <span className="mr-auto text-sm text-destructive">
                      Email isn’t set up yet — add SMTP_PASS to .env.local.
                    </span>
                  )}
                  {counts.invalid > 0 && mailStatus?.configured && (
                    <span className="mr-auto text-sm text-muted-foreground">
                      Rows marked “Needs fix” will be skipped.
                    </span>
                  )}
                  {sending ? (
                    <Button variant="destructive" onClick={() => (stopRef.current = true)}>
                      <Square /> Stop after current
                    </Button>
                  ) : (
                    <>
                      {counts.failed > 0 && (
                        <Button variant="outline" onClick={() => sendAll(true)} disabled={!mailStatus?.configured}>
                          <RotateCcw /> Retry {counts.failed} failed
                        </Button>
                      )}
                      {confirming ? (
                        <>
                          <Button variant="ghost" onClick={() => setConfirming(false)}>
                            Cancel
                          </Button>
                          <Button onClick={() => sendAll(false)}>
                            <Send /> Yes, send {counts.ready} emails
                          </Button>
                        </>
                      ) : (
                        <Button
                          onClick={() => setConfirming(true)}
                          disabled={!mailStatus?.configured || counts.ready === 0}
                        >
                          <Send /> Send to {counts.ready} students
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-primary">{children}</code>;
}

function Cell({
  value,
  placeholder,
  onChange,
  disabled,
  invalid,
  wide,
}: {
  value: string;
  placeholder?: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  wide?: boolean;
}) {
  return (
    <td className="px-1 py-1">
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className={`h-8 w-full rounded-md border border-transparent bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground/70 hover:border-input focus:border-primary disabled:opacity-60 aria-invalid:border-destructive/60 ${wide ? "min-w-44" : "min-w-24"}`}
      />
    </td>
  );
}

/**
 * Date picker for one student. Empty means "use the common letter date" (shown dimmed);
 * picking a date stores it in the letter format, e.g. "31st Oct 2026".
 */
function DateCell({
  value,
  fallbackIso,
  onChange,
  disabled,
}: {
  value: string;
  fallbackIso: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const parsed = value ? parseLetterDate(value) : null;
  const usingDefault = !value;
  const invalid = Boolean(value) && !parsed;
  const inputValue = parsed ? toIso(parsed) : usingDefault ? fallbackIso : "";
  const letterText = parsed ? value : usingDefault ? formatIsoDate(fallbackIso) : `"${value}" is not a valid date — pick one`;

  return (
    <td className="px-1 py-1">
      <div className="flex items-center gap-0.5">
        <input
          type="date"
          value={inputValue}
          onChange={(e) => onChange(e.target.value ? formatIsoDate(e.target.value) : "")}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          title={usingDefault ? `Common date: ${letterText}` : letterText}
          className={`h-8 w-36 rounded-md border border-transparent bg-transparent px-2 text-sm outline-none hover:border-input focus:border-primary disabled:opacity-60 aria-invalid:border-destructive/60 ${usingDefault ? "text-muted-foreground" : ""}`}
        />
        {!usingDefault && !disabled && (
          <button
            type="button"
            onClick={() => onChange("")}
            title="Use the common letter date"
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <RotateCcw className="size-3" />
          </button>
        )}
      </div>
    </td>
  );
}

function StatusPill({ status, missing, duplicate }: { status: Status; missing: string[]; duplicate: boolean }) {
  if (status.state === "sending")
    return (
      <Badge variant="secondary">
        <Loader2 className="animate-spin" /> Sending
      </Badge>
    );
  if (status.state === "sent")
    return (
      <Badge title={`Sent to ${status.message}`}>
        <CheckCircle2 /> Sent
      </Badge>
    );
  if (status.state === "failed")
    return (
      <Badge variant="destructive" title={status.message}>
        <XCircle /> Failed
      </Badge>
    );
  if (missing.length)
    return (
      <Badge variant="destructive" title={`Missing ${missing.join(", ")}`}>
        Needs fix
      </Badge>
    );
  if (duplicate)
    return (
      <Badge variant="secondary" title="Same email as an earlier row — will not be sent again">
        Duplicate
      </Badge>
    );
  return <Badge variant="outline">Ready</Badge>;
}

function SenderBadge({ status }: { status: MailStatus }) {
  if (!status) return null;
  if (!status.configured)
    return (
      <Badge variant="destructive" className="h-7 px-3">
        Sender not configured
      </Badge>
    );
  return (
    <Badge variant="secondary" className="h-7 px-3">
      <Mail className="text-primary" /> Sending as {status.fromName} &lt;{status.from}&gt;
    </Badge>
  );
}
