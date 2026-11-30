# HR_Project_for_mails

HR portal for emailing **Internship Completion Certificates** to students in bulk.
HR uploads an Excel/CSV sheet, the portal builds a personalised PDF certificate for each
student (Dridha Technologies letterhead, signature, name, role, duration, date) and emails it
from a Google Workspace mailbox.

Built with Next.js (App Router), TypeScript, Tailwind CSS and shadcn/ui.

## Features

- Upload `.xlsx` or `.csv` — columns are detected by name: **Name**, **Email**, and optionally **Role**, **Duration**
- Letters are always dated **today** (Indian time) at the moment they are sent; any Date column in the sheet is ignored
- Common details (role, duration) fill any blank cells, so a sheet with only Name + Email works
- Editable table with letter preview and validation (missing/invalid emails are flagged, duplicate emails are skipped)
- Editable subject and message with placeholders: `{{name}}`, `{{role}}`, `{{duration}}`, `{{date}}`
- "Send test to me" before the real batch
- Sends one email at a time (1.2s apart) with live status per row, Stop, and Retry failed
- Login form (username + password from `.env.local`); sessions last 12 hours

## Setup

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                   # http://localhost:3000
```

### Environment variables (`.env.local`)

| Variable | Description |
| --- | --- |
| `SMTP_USER` | Sender mailbox, e.g. `hr@yourcompany.com` |
| `SMTP_PASS` | Google **App Password** (Google Account → Security → 2-Step Verification → App passwords). Not the normal password. |
| `SMTP_HOST` / `SMTP_PORT` | Defaults: `smtp.gmail.com` / `465` |
| `MAIL_FROM_NAME` | Name shown in the inbox, e.g. `Dridha Technologies HR` |
| `MAIL_REPLY_TO` | Optional reply-to address |
| `PORTAL_USERNAME` / `PORTAL_PASSWORD` | **Required.** Login for the portal. Until both are set nobody can sign in. |
| `SESSION_SECRET` | Optional random string that signs the login cookie. Changing it (or the password) signs everyone out. |

`.env.local` is git-ignored — never commit it.

## Sending limits

Google Workspace allows about 2,000 emails per user per day (500 for trial / free Gmail accounts).
If the limit is hit, Gmail pauses sending for up to 24 hours; use **Retry failed** afterwards.

## Project structure

```
src/
  app/page.tsx              Portal page
  app/api/preview/route.ts  Returns the certificate PDF for one student
  app/api/send/route.ts     Builds the PDF and emails it
  app/api/status/route.ts   Reports whether the sender is configured
  components/mail-portal.tsx  Portal UI
  lib/letter-pdf.ts         Certificate layout (pdf-lib)
  lib/letter-data.ts        Shared types, date formatting, validation, templates
  lib/parse-sheet.ts        Excel/CSV import
  lib/mailer.ts             SMTP (nodemailer)
  app/login/                Login page, form and login/logout actions
  lib/session.ts            Signed session cookie helpers
  proxy.ts                  Redirects to /login unless signed in
public/
  letter/logo.png, letter/signature.png   Letterhead assets
  sample-students.csv                     Sample upload sheet
```
