/**
 * Generates the branded social-share cards (Open Graph / Twitter Card images) in public/og/.
 *
 *   cd apps/web && node scripts/generate-og-images.mjs
 *
 * One 1200x630 JPEG per section and locale (public/og/<section>-<locale>.jpg), using the `seo`
 * namespace of messages/en.json + messages/bn.json as the copy (the same text src/lib/seo.ts puts
 * in the meta tags) and the real logo from public/brand/nir-logo.svg.
 *
 * Why pre-rendered files instead of next/og (ImageResponse): next/og's renderer (Satori) does no
 * complex-script shaping, so Bangla conjuncts and vowel signs come out broken. sharp's SVG renderer
 * (librsvg + Pango/HarfBuzz) shapes Bangla correctly. It needs a Bangla-capable system font:
 * "Nirmala UI" ships with Windows; on Linux install e.g. fonts-noto-core ("Noto Sans Bengali").
 * The output is committed, so production/Docker never needs these fonts. Re-run this script
 * whenever the `seo.*.card` / `seo.*.title` copy or the logo changes, then commit public/og/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'og');
fs.mkdirSync(outDir, { recursive: true });

const W = 1200;
const H = 630;
const SECTIONS = ['home', 'about', 'repository', 'challenges', 'news', 'resources', 'statistics', 'faq', 'contact', 'submit'];

const FONT = {
  en: "'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
  bn: "'Nirmala UI', 'Noto Sans Bengali', 'Hind Siliguri', 'Segoe UI', sans-serif",
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Rough advance width of a string, in em. Deliberately generous, so wrapping errs short. */
function emWidth(text, locale) {
  let w = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x0980 && cp <= 0x09ff) {
      // Bengali: dependent vowel signs / virama / nukta mostly don't advance on their own.
      const combining = (cp >= 0x09bc && cp <= 0x09d7 && cp !== 0x09bd) || cp === 0x0981 || cp === 0x0982 || cp === 0x0983;
      w += combining ? 0.12 : 0.62;
    } else if (ch === ' ') w += 0.28;
    else if (/[A-Z]/.test(ch)) w += 0.66;
    else if (/[mwMW]/.test(ch)) w += 0.85;
    else if (/[iljtf.,'’|·]/.test(ch)) w += 0.3;
    else w += locale === 'bn' ? 0.56 : 0.54;
  }
  return w;
}

function greedyWrap(text, fontSize, maxWidth, locale) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (emWidth(next, locale) * fontSize > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Greedy wrap, then narrow the width as far as the line count allows, so lines come out even. */
function wrap(text, fontSize, maxWidth, locale, maxLines) {
  let lines = greedyWrap(text, fontSize, maxWidth, locale);
  if (lines.length > 1 && lines.length <= maxLines) {
    let lo = 0;
    let hi = maxWidth;
    while (hi - lo > 4) {
      const mid = (lo + hi) / 2;
      if (greedyWrap(text, fontSize, mid, locale).length === lines.length) hi = mid;
      else lo = mid;
    }
    lines = greedyWrap(text, fontSize, hi, locale);
  }
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1].replace(/[\s,;:—-]+$/, '')}…`;
    return kept;
  }
  return lines;
}

/** Inner markup of the logo SVG (defs + groups), to nest inside the card at any size. */
const logoSvg = fs.readFileSync(path.join(root, 'public', 'brand', 'nir-logo.svg'), 'utf8');
const logoInner = logoSvg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
// The mark alone (no wordmark), used large and faint as a background motif.
const markOnly = logoInner.replace(/<!-- Wordmark -->[\s\S]*$/, '').replace(/id="(\w+)"/g, 'id="bg$1"').replace(/url\(#(\w+)\)/g, 'url(#bg$1)');

function card({ locale, eyebrow, headline, footerLeft, footerRight }) {
  const font = FONT[locale];
  const size = locale === 'bn' ? 66 : 68;
  const lineH = Math.round(size * (locale === 'bn' ? 1.32 : 1.14));
  const lines = wrap(headline, size, 900, locale, 3);
  const blockBottom = 512;
  const firstBaseline = blockBottom - (lines.length - 1) * lineH;
  const eyebrowY = firstBaseline - size - 26;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#13243F"/>
      <stop offset="1" stop-color="#1B3B6F"/>
    </linearGradient>
    <radialGradient id="glowGreen" cx="0.92" cy="0.95" r="0.6">
      <stop offset="0" stop-color="#00A86B" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#00A86B" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowAmber" cx="0.05" cy="0" r="0.45">
      <stop offset="0" stop-color="#F7B733" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#F7B733" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="band" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#00A86B"/>
      <stop offset="0.5" stop-color="#F7B733"/>
      <stop offset="1" stop-color="#E74C3C"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bgGrad)"/>
  <rect width="${W}" height="${H}" fill="url(#glowGreen)"/>
  <rect width="${W}" height="${H}" fill="url(#glowAmber)"/>

  <!-- faint oversized mark, bleeding off the right edge -->
  <svg x="760" y="-40" width="620" height="620" viewBox="30 20 160 160" opacity="0.10">${markOnly}</svg>

  <!-- logo on a white plate, so its navy/green/red keep their contrast -->
  <rect x="64" y="56" width="412" height="132" rx="20" fill="#FFFFFF"/>
  <svg x="76" y="62" width="360" height="120" viewBox="0 0 600 200">${logoInner}</svg>

  ${
    eyebrow
      ? `<text x="68" y="${eyebrowY}" font-family="${font}" font-size="${locale === 'bn' ? 30 : 26}" font-weight="700"
        letter-spacing="${locale === 'bn' ? 0 : 3}" fill="#5FE0A8">${esc(locale === 'bn' ? eyebrow : eyebrow.toUpperCase())}</text>`
      : ''
  }
  ${lines
    .map(
      (l, i) =>
        `<text x="64" y="${firstBaseline + i * lineH}" font-family="${font}" font-size="${size}" font-weight="700" fill="#FFFFFF">${esc(l)}</text>`,
    )
    .join('\n  ')}

  <text x="68" y="580" font-family="${font}" font-size="${locale === 'bn' ? 24 : 22}" font-weight="600" fill="#FFFFFF" fill-opacity="0.78">${esc(footerLeft)}</text>
  <text x="${W - 64}" y="580" text-anchor="end" font-family="${font}" font-size="${locale === 'bn' ? 22 : 20}" fill="#FFFFFF" fill-opacity="0.6">${esc(footerRight)}</text>
  <rect x="0" y="${H - 10}" width="${W}" height="10" fill="url(#band)"/>
</svg>`;
}

let total = 0;
for (const locale of ['en', 'bn']) {
  const seo = JSON.parse(fs.readFileSync(path.join(root, 'messages', `${locale}.json`), 'utf8')).seo;
  for (const key of SECTIONS) {
    const page = seo.pages[key];
    const svg = card({
      locale,
      // Home: no eyebrow — the logo plate and the footer already name the site and the country.
      eyebrow: key === 'home' ? '' : page.title,
      headline: page.card,
      footerLeft: `${seo.siteName} · ${seo.country}`,
      footerRight: seo.org,
    });
    const file = path.join(outDir, `${key}-${locale}.jpg`);
    await sharp(Buffer.from(svg)).jpeg({ quality: 88, chromaSubsampling: '4:4:4', mozjpeg: true }).toFile(file);
    const kb = Math.round(fs.statSync(file).size / 1024);
    total += kb;
    console.log(`${path.relative(root, file)}  ${kb} KB`);
  }
}
console.log(`done — ${total} KB total`);
