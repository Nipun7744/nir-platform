import path from 'node:path';
import fs from 'node:fs/promises';
import sharp from 'sharp';

/**
 * GET /share-image.jpg?src=/uploads/... (2026-11-29)
 *
 * Serves an innovation photo / challenge banner / news cover as a social-share image: 1200x630
 * (the 1.91:1 ratio Facebook, LinkedIn, X and WhatsApp all crop to), JPEG, well under WhatsApp's
 * ~300 KB preview limit. Uploaded originals can be several MB in any aspect ratio, and WhatsApp
 * silently shows no image at all when it is too large.
 *
 * Only same-site paths are accepted (`/uploads/...` from the API, anything else from public/),
 * so this can't be used as an open image proxy. The `.jpg` in the route name keeps it outside the
 * next-intl middleware (its matcher skips paths with a dot), so no locale prefix is involved.
 */
export const runtime = 'nodejs';

const W = 1200;
const H = 630;
const PUBLIC_DIR = path.join(process.cwd(), 'public');

async function loadSource(src: string): Promise<Buffer | null> {
  if (src.startsWith('/uploads/')) {
    const base = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    const res = await fetch(`${base.replace(/\/+$/, '')}${src}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  }
  const file = path.resolve(PUBLIC_DIR, `.${src}`);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return null; // path traversal
  return fs.readFile(file).catch(() => null);
}

export async function GET(request: Request) {
  const src = new URL(request.url).searchParams.get('src') ?? '';
  const fallback = () => Response.redirect(new URL('/og/home-en.jpg', request.url), 302);

  // Same-site absolute paths only: no scheme, no protocol-relative `//host`, no backslashes.
  if (!/^\/(?!\/)[^\\?#]*$/.test(src) || src.includes('..')) return fallback();

  try {
    const input = await loadSource(decodeURI(src));
    if (!input) return fallback();
    const jpeg = await sharp(input, { failOn: 'none' })
      .rotate() // honour EXIF orientation from phone photos
      .resize(W, H, { fit: 'cover', position: 'attention' })
      .flatten({ background: '#ffffff' }) // transparent PNG logos → white, not black
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
    return new Response(new Uint8Array(jpeg), {
      headers: {
        'Content-Type': 'image/jpeg',
        'Content-Length': String(jpeg.length),
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      },
    });
  } catch {
    return fallback();
  }
}
