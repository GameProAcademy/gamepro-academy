/**
 * Certificate PDF, generated in the browser from the PUBLIC verification record
 * (verify_certificate RPC): the PDF can never claim more than the database says, and no server,
 * storage or cost is involved. A4 landscape, GamePro dark identity, QR code to /verify/<code>.
 * Fonts are the app's own OFL fonts (Chakra Petch, IBM Plex Sans/Mono), embedded as subsets.
 */
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import QRCode from 'qrcode';
// Subsets merged per family (latin, latin-ext, cyrillic, greek, vietnamese) with fontTools; OFL-1.1.
import chakraFont from '../assets/cert/chakra-petch-700.ttf?url';
import plexFont from '../assets/cert/ibm-plex-sans-400.ttf?url';
import monoFont from '../assets/cert/ibm-plex-mono-400.ttf?url';

export interface CertificateData {
  code: string;
  studentName: string;
  courseTitle: string;
  issuedAt: string;
  origin: string;
  locale: string;
  labels: {
    title: string;
    awardedTo: string;
    completed: string;
    issued: string;
    verify: string;
  };
}

const C = {
  bg: rgb(0.043, 0.059, 0.078), // #0B0F14 (e-mail/app shell)
  panel: rgb(0.067, 0.094, 0.129), // #111821
  line: rgb(0.2, 0.23, 0.27),
  lime: rgb(0.643, 0.933, 0.396), // #A4EE65
  text: rgb(0.96, 0.97, 0.98),
  muted: rgb(0.6, 0.64, 0.69),
};

async function bytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`asset ${url}: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

/** First font whose character set covers every character of `text` (fallback: the first). */
export function pickFont(fonts: PDFFont[], text: string): PDFFont {
  const chars = [...text].filter((ch) => ch.trim() !== '').map((ch) => ch.codePointAt(0) ?? 0);
  for (const f of fonts) {
    const set = new Set(f.getCharacterSet());
    if (chars.every((c) => set.has(c))) return f;
  }
  return fonts[0] as PDFFont;
}

/** Largest size ≤ max that fits `width` (never below min; the text is then wrapped by the caller). */
export function fitSize(font: PDFFont, text: string, width: number, max: number, min: number) {
  let size = max;
  while (size > min && font.widthOfTextAtSize(text, size) > width) size -= 1;
  return size;
}

function centered(
  page: PDFPage,
  text: string,
  font: PDFFont,
  size: number,
  y: number,
  color = C.text,
) {
  const w = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: (page.getWidth() - w) / 2, y, size, font, color });
}

/** Splits into at most two lines that fit `width` at `size`. */
export function wrapTwo(font: PDFFont, text: string, size: number, width: number): string[] {
  if (font.widthOfTextAtSize(text, size) <= width) return [text];
  const words = text.split(/\s+/);
  let first = '';
  for (let i = 0; i < words.length; i++) {
    const tryLine = first ? `${first} ${words[i]}` : (words[i] ?? '');
    if (font.widthOfTextAtSize(tryLine, size) > width && first) {
      return [first, words.slice(i).join(' ')];
    }
    first = tryLine;
  }
  return [first];
}

export async function buildCertificatePdf(d: CertificateData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`${d.labels.title} — ${d.courseTitle}`);
  pdf.setAuthor('GamePro Academy');
  pdf.setSubject(`${d.studentName} — ${d.code}`);
  pdf.setCreator('GamePro Academy');
  pdf.setLanguage(d.locale);

  const [cb, pb, mb, logoBytes] = await Promise.all([
    bytes(chakraFont),
    bytes(plexFont),
    bytes(monoFont),
    bytes(`${d.origin}/email/gamepro-academy-logo-v2.png`),
  ]);
  const opts = { subset: true };
  const display = [await pdf.embedFont(cb, opts)];
  const sans = [await pdf.embedFont(pb, opts)];
  const mono = await pdf.embedFont(mb, opts);
  const any = [...display, ...sans];

  const page = pdf.addPage([842, 595]);
  const W = page.getWidth();
  const H = page.getHeight();
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.bg });

  // Radar motif (original vector art, same language as the app's TacticalBackdrop).
  for (const r of [90, 160, 230, 300]) {
    page.drawCircle({
      x: W - 40,
      y: 40,
      size: r,
      borderColor: C.lime,
      borderWidth: 0.6,
      opacity: 0,
      borderOpacity: 0.12,
    });
  }
  page.drawRectangle({
    x: 24,
    y: 24,
    width: W - 48,
    height: H - 48,
    borderColor: C.line,
    borderWidth: 1,
  });
  // Corner ticks.
  const tick = (x: number, y: number, dx: number, dy: number) => {
    page.drawLine({ start: { x, y }, end: { x: x + dx, y }, thickness: 2, color: C.lime });
    page.drawLine({ start: { x, y }, end: { x, y: y + dy }, thickness: 2, color: C.lime });
  };
  tick(24, 24, 36, 36);
  tick(W - 24, 24, -36, 36);
  tick(24, H - 24, 36, -36);
  tick(W - 24, H - 24, -36, -36);

  const logo = await pdf.embedPng(logoBytes);
  const lw = 139;
  const lh = (logo.height / logo.width) * lw;
  page.drawImage(logo, { x: 56, y: H - 56 - lh, width: lw, height: lh });

  // HUD label (crosshair + spaced uppercase).
  const label = d.labels.title.toUpperCase();
  const lf = pickFont([mono, ...sans], label);
  const ls = 11;
  const lwid = lf.widthOfTextAtSize(label, ls);
  const lx = (W - lwid) / 2 + 8;
  const ly = H - 170;
  page.drawCircle({ x: lx - 14, y: ly + 4, size: 3, color: C.lime });
  page.drawText(label, { x: lx, y: ly, size: ls, font: lf, color: C.lime });

  centered(page, d.labels.awardedTo, pickFont(sans, d.labels.awardedTo), 13, H - 215, C.muted);

  const name = d.studentName.toUpperCase();
  const nf = pickFont(any, name);
  const ns = fitSize(nf, name, W - 160, 40, 22);
  centered(page, name, nf, ns, H - 268);
  page.drawLine({
    start: { x: W / 2 - 160, y: H - 284 },
    end: { x: W / 2 + 160, y: H - 284 },
    thickness: 1,
    color: C.lime,
    opacity: 0.6,
  });

  centered(page, d.labels.completed, pickFont(sans, d.labels.completed), 13, H - 318, C.muted);
  const title = d.courseTitle;
  const tf = pickFont(any, title);
  const ts = fitSize(tf, title, W - 200, 26, 16);
  const lines = wrapTwo(tf, title, ts, W - 200);
  lines.forEach((line, i) => centered(page, line, tf, ts, H - 356 - i * (ts + 6)));

  // Footer: date + code on the left, QR on the right.
  const date = new Date(d.issuedAt).toLocaleDateString(d.locale, {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const issued = `${d.labels.issued}: ${date}`;
  page.drawText(issued, { x: 56, y: 92, size: 11, font: pickFont(sans, issued), color: C.text });
  const url = `${d.origin}/verify/${d.code}`;
  page.drawText(d.labels.verify, {
    x: 56,
    y: 72,
    size: 9,
    font: pickFont(sans, d.labels.verify),
    color: C.muted,
  });
  page.drawText(url, { x: 56, y: 58, size: 9, font: mono, color: C.lime });

  const qrPng = await QRCode.toDataURL(url, {
    margin: 1,
    width: 360,
    color: { dark: '#0B0F14', light: '#F5F7FA' },
    errorCorrectionLevel: 'M',
  });
  const qr = await pdf.embedPng(qrPng);
  page.drawRectangle({ x: W - 56 - 96, y: 52, width: 96, height: 96, color: C.panel });
  page.drawImage(qr, { x: W - 56 - 92, y: 56, width: 88, height: 88 });

  return pdf.save();
}

export function downloadPdf(bytesOut: Uint8Array, filename: string) {
  const blob = new Blob([bytesOut as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
