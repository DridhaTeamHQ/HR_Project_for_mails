import { renderLetterPdf, letterFileName } from "@/lib/letter-pdf";
import type { LetterDetails } from "@/lib/letter-data";

export async function POST(request: Request) {
  const body = (await request.json()) as Partial<LetterDetails>;
  const details: LetterDetails = {
    name: String(body.name ?? ""),
    role: String(body.role ?? ""),
    duration: String(body.duration ?? ""),
    date: String(body.date ?? ""),
  };
  const pdf = await renderLetterPdf(details);
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${letterFileName(details.name)}"`,
      "Cache-Control": "no-store",
    },
  });
}
