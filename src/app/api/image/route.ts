// Serves card and sprite images from our own origin. Canvas export refuses to read
// images from hosts that don't send CORS headers, so TierBinder loads every image
// through here, which also keeps one cache of them. Only known image hosts are allowed, so this can't
// be used as an open proxy.
const ALLOWED_HOSTS = new Set([
  'assets.tcgdex.net',
  // pokemon-tcg-data's images, for cards TCGdex has none for (extra-images.json)
  'images.scrydex.com',
  'images.pokemontcg.io',
]);

// Only raster images: an SVG served from our own origin could run script if opened
// directly, and nothing TierBinder loads is one (the hosts send WebP, PNG and JPEG)
const ALLOWED_TYPES = new Set(['image/webp', 'image/png', 'image/jpeg', 'image/avif', 'image/gif']);

const MAX_BYTES = 5_000_000;

// Gives up on a host that doesn't answer, rather than holding the function open until
// Vercel's own limit
const TIMEOUT_MS = 10_000;

export async function GET(req: Request) {
  let url: URL;
  try {
    url = new URL(new URL(req.url).searchParams.get('url') ?? '');
  } catch {
    return Response.json({ error: 'Need an Image URL' }, { status: 400 });
  }
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.has(url.hostname)) {
    return Response.json({ error: 'Image Host Not Allowed' }, { status: 400 });
  }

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
