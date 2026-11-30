import { connection } from "next/server";

import { mailConfig } from "@/lib/mailer";

export async function GET() {
  await connection(); // always read env at request time
  const cfg = mailConfig();
  return Response.json({ configured: cfg.configured, from: cfg.user, fromName: cfg.fromName });
}
