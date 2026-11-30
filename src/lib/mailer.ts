import "server-only";

import nodemailer, { type Transporter } from "nodemailer";

export function mailConfig() {
  const user = process.env.SMTP_USER?.trim() ?? "";
  const pass = process.env.SMTP_PASS?.replace(/\s+/g, "") ?? ""; // Google shows app passwords with spaces
  return {
    host: process.env.SMTP_HOST?.trim() || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT || 465),
    user,
    pass,
    fromName: process.env.MAIL_FROM_NAME?.trim() || "Dridha Technologies HR",
    replyTo: process.env.MAIL_REPLY_TO?.trim() || undefined,
    configured: Boolean(user && pass),
  };
}

let transporter: Transporter | null = null;
let transporterKey = "";

export function getTransporter() {
  const cfg = mailConfig();
  if (!cfg.configured) {
    throw new Error("Email is not configured. Set SMTP_USER and SMTP_PASS in .env.local and restart the server.");
  }
  const key = `${cfg.host}:${cfg.port}:${cfg.user}:${cfg.pass}`;
  if (!transporter || key !== transporterKey) {
    transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.port === 465,
      auth: { user: cfg.user, pass: cfg.pass },
      pool: true,
      maxConnections: 1,
      maxMessages: 50,
    });
    transporterKey = key;
  }
  return { transporter, cfg };
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function textToHtml(text: string) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#111">${escapeHtml(text)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 12px">${p.replace(/\n/g, "<br>")}</p>`)
    .join("")}</div>`;
}
