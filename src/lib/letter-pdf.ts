import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";

import type { LetterDetails } from "@/lib/letter-data";

// Page geometry taken from the original Word/PDF letter (US Letter, 1" margins).
const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN = 72;
const CONTENT_W = PAGE_W - MARGIN * 2;
const ASCENT = 0.905; // Arial/Helvetica ascent, used to turn "top" into baseline
const BLACK = rgb(0, 0, 0);

let imageCache: Promise<{ logo: Uint8Array; signature: Uint8Array }> | null = null;
function loadImages() {
  if (!imageCache) {
    const dir = path.join(process.cwd(), "public", "letter");
    imageCache = Promise.all([
      readFile(path.join(dir, "logo.png")),
      readFile(path.join(dir, "signature.png")),
    ]).then(([logo, signature]) => ({ logo, signature }));
  }
  return imageCache;
}

/** Standard PDF fonts only support Latin-1; strip anything they can't draw. */
function clean(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7E -ÿ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

type Segment = { text: string; bold?: boolean };
type Fonts = { regular: PDFFont; bold: PDFFont };

/** Top-left based y helper: converts a "top of line" position into pdf-lib's baseline y. */
function baseline(top: number, size: number) {
  return PAGE_H - (top + ASCENT * size);
}

function drawCentered(page: PDFPage, text: string, font: PDFFont, size: number, top: number, underline: boolean) {
  const width = font.widthOfTextAtSize(text, size);
  const x = (PAGE_W - width) / 2;
  const y = baseline(top, size);
  page.drawText(text, { x, y, size, font, color: BLACK });
  if (underline) {
    page.drawLine({
      start: { x, y: y - 1.6 },
      end: { x: x + width, y: y - 1.6 },
      thickness: 0.8,
      color: BLACK,
    });
  }
}

/**
 * Draws a paragraph made of mixed regular/bold segments, wrapping at CONTENT_W.
 * Returns the "top" position just below the last line.
 */
function drawParagraph(page: PDFPage, segments: Segment[], fonts: Fonts, size: number, top: number, lineHeight: number) {
  type Word = { text: string; font: PDFFont };
  const words: Word[] = [];
  for (const seg of segments) {
    const font = seg.bold ? fonts.bold : fonts.regular;
    for (const w of seg.text.split(" ")) if (w) words.push({ text: w, font });
  }

  const lines: Word[][] = [];
  let line: Word[] = [];
  let lineWidth = 0;
  for (const word of words) {
    const w = word.font.widthOfTextAtSize(word.text, size);
    const space = line.length ? fonts.regular.widthOfTextAtSize(" ", size) : 0;
    if (line.length && lineWidth + space + w > CONTENT_W + 6) {
      lines.push(line);
      line = [word];
      lineWidth = w;
    } else {
      line.push(word);
      lineWidth += space + w;
    }
  }
  if (line.length) lines.push(line);

  let y = top;
  for (const l of lines) {
    let x = MARGIN;
    const by = baseline(y, size);
    l.forEach((word, i) => {
      if (i > 0) x += fonts.regular.widthOfTextAtSize(" ", size);
      page.drawText(word.text, { x, y: by, size, font: word.font, color: BLACK });
      x += word.font.widthOfTextAtSize(word.text, size);
    });
    y += lineHeight;
  }
  return y;
}

export async function renderLetterPdf(details: LetterDetails): Promise<Uint8Array> {
  const name = clean(details.name);
  const role = clean(details.role).replace(/\.+$/, "");
  const duration = clean(details.duration);
  const date = clean(details.date);

  const doc = await PDFDocument.create();
  doc.setTitle(`Internship Completion Letter - ${name}`);
  doc.setAuthor("Dridha Technologies Pvt. Ltd");
  doc.setCreator("Dridha HR Portal");

  const page = doc.addPage([PAGE_W, PAGE_H]);
  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
  };

  const images = await loadImages();
  const logo = await doc.embedPng(images.logo);
  const signature = await doc.embedPng(images.signature);

  // Logo (top right)
  page.drawImage(logo, { x: 435.75, y: PAGE_H - 72 - 87.75, width: 104.25, height: 87.75 });

  // Title
  drawCentered(page, "Internship Completion Certificate", fonts.bold, 14, 214.3, true);

  // Date
  page.drawText(`Date: ${date}`, { x: MARGIN, y: baseline(296.6, 12), size: 12, font: fonts.bold, color: BLACK });

  // Salutation
  drawCentered(page, "To Whomever It May Concern", fonts.bold, 12, 339.3, true);

  // Body
  const LINE = 14.9;
  let top = drawParagraph(
    page,
    [
      { text: "This is to certify that " },
      { text: name, bold: true },
      { text: " has completed an internship with Dridha Technologies Pvt. Ltd as a " },
      { text: `${role}.`, bold: true },
    ],
    fonts,
    12,
    381.7,
    LINE,
  );

  top = drawParagraph(
    page,
    [
      {
        text: `During their ${duration} tenure, their services were found to be satisfactory, and they always took up work with full enthusiasm and completed it on time.`,
      },
    ],
    fonts,
    12,
    top + 13.7,
    LINE,
  );

  top = drawParagraph(page, [{ text: "We wish them all the best and every success in life." }], fonts, 12, top + 26.1, LINE);

  // Sign-off
  top += 12.9;
  page.drawText("Dridha Technologies Pvt. Ltd", { x: MARGIN, y: baseline(top, 12), size: 12, font: fonts.bold, color: BLACK });

  top += 43.6;
  page.drawImage(signature, { x: MARGIN, y: PAGE_H - top - 33.75, width: 117, height: 33.75 });

  top += 49.4;
  const signer = "Saideep Reddy Borra";
  page.drawText(signer, { x: MARGIN, y: baseline(top, 11), size: 11, font: fonts.bold, color: BLACK });
  const signerW = fonts.bold.widthOfTextAtSize(signer, 11);
  const titleW = fonts.bold.widthOfTextAtSize("COO", 11);
  page.drawText("COO", {
    x: MARGIN + (signerW - titleW) / 2,
    y: baseline(top + 14.6, 11),
    size: 11,
    font: fonts.bold,
    color: BLACK,
  });

  return doc.save();
}

export function letterFileName(name: string) {
  const safe = clean(name).replace(/[\\/:*?"<>|]/g, "") || "Student";
  return `Internship Completion Letter - ${safe}.pdf`;
}
