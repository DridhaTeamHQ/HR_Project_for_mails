import { applyTemplate, isValidEmail, missingFields, todayLetterDate, type Recipient } from "@/lib/letter-data";
import { letterFileName, renderLetterPdf } from "@/lib/letter-pdf";
import { getTransporter, textToHtml } from "@/lib/mailer";

type SendRequest = {
  recipient: Recipient;
  subject: string;
  body: string;
  /** When set, the email goes here instead of the student (used for "Send test to me"). */
  overrideTo?: "self";
};

export async function POST(request: Request) {
  try {
    const { recipient, subject, body, overrideTo } = (await request.json()) as SendRequest;

    const missing = missingFields(recipient);
    if (missing.length) {
      return Response.json({ ok: false, error: `Missing ${missing.join(", ")}` }, { status: 400 });
    }
    if (!subject?.trim() || !body?.trim()) {
      return Response.json({ ok: false, error: "Email subject and message are required" }, { status: 400 });
    }

    const { transporter, cfg } = getTransporter();
    const to = overrideTo === "self" ? cfg.user : recipient.email.trim();
    if (!isValidEmail(to)) {
      return Response.json({ ok: false, error: "Invalid recipient email" }, { status: 400 });
    }

    // The letter is always dated the day it is sent.
    const date = todayLetterDate();
    const pdf = await renderLetterPdf({ ...recipient, date });
    const text = applyTemplate(body, recipient, date);

    const info = await transporter.sendMail({
      from: { name: cfg.fromName, address: cfg.user },
      to,
      replyTo: cfg.replyTo,
      subject: (overrideTo === "self" ? "[TEST] " : "") + applyTemplate(subject, recipient, date),
      text,
      html: textToHtml(text),
      attachments: [
        {
          filename: letterFileName(recipient.name),
          content: Buffer.from(pdf),
          contentType: "application/pdf",
        },
      ],
    });

    return Response.json({ ok: true, to, messageId: info.messageId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to send email";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
