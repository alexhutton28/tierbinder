import { IMAGE_HOSTS } from '../../imageHosts';
import RETIRED from '../retired-images.json';

// Serves card images from our own origin: the backup when loading one straight from its
// host fails (loadImage in cards.ts), since an image from our origin never blocks canvas
// export. Only the card image hosts (imageHosts.ts) are allowed, so this can't be used as
// an open proxy.

// Only raster images: an SVG served from our own origin could run script if opened
// directly, and nothing TierBinder loads is one (the hosts send WebP, PNG, JPEG and AVIF)
const ALLOWED_TYPES = new Set(['image/webp', 'image/png', 'image/jpeg', 'image/avif', 'image/gif']);

const MAX_BYTES = 5_000_000;

// Gives up on a host that doesn't answer, rather than holding the function open until
// Vercel's own limit
const TIMEOUT_MS = 10_000;

// CardCorpus's picture id for each full-size image pokemon-tcg-data filled in before
// December 2026, by address. Boards and links saved then still name those addresses, and
// their hosts may go (docs/notes/tcgdex.md). The browser has already tried the host by the
// time it asks here, so the same card's picture on CardCorpus is served instead.
const retired = new Map(Object.entries(RETIRED));

export async function GET(req: Request) {
  let url: URL;
  try {
    url = new URL(new URL(req.url).searchParams.get('url') ?? '');
  } catch {
    return Response.json({ error: 'Need an Image URL' }, { status: 400 });
  }
  if (url.protocol !== 'https:' || !IMAGE_HOSTS.has(url.hostname)) {
    return Response.json({ error: 'Image Host Not Allowed' }, { status: 400 });
  }
  const replacement = retired.get(url.href);
  if (replacement) url = new URL(`https://img.cardcorpus.com/s1/960/${replacement}.avif`);

  try {
    // No redirects: they could lead off the allowed hosts
    const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
    const type = (res.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
    if (!res.ok || !ALLOWED_TYPES.has(type)) {
      // Lets the connection go rather than holding it until the timeout
      void res.body?.cancel();
      return Response.json({ error: 'Image Not Found' }, { status: 404 });
    }
    // Refused before downloading when the host says how big it is, else after
    if (Number(res.headers.get('Content-Length')) > MAX_BYTES) {
      void res.body?.cancel();
      return Response.json({ error: 'Image Too Large' }, { status: 413 });
    }
    const body = await res.arrayBuffer();
    if (body.byteLength > MAX_BYTES) {
      return Response.json({ error: 'Image Too Large' }, { status: 413 });
    }
    return new Response(body, {
      headers: {
        'Content-Type': type,
        // Browsers keep to that type rather than guessing another from the bytes
        'X-Content-Type-Options': 'nosniff',
        // Card images never change
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (e) {
    console.error('API /api/image error:', e);
    return Response.json({ error: 'Image Fetch Failed' }, { status: 502 });
  }
}
