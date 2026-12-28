// The board is carried in the link itself, deflated and base64url'd after `#board=`:
// browsers never send the fragment to the server, so nothing is stored anywhere. About 600
// characters for a small board and a few thousand for a full one.

import { parseGraphic } from './document';
import type { GameId } from './games';
import { typeOf, type Graphic } from './graphics';

const HASH_KEY = 'board';
// So a later format can still read today's links
const FORMAT = '1';
// A full board is well under 100 KB. The cards are capped too: repeated cards pack small,
// so a short link could otherwise hold a board too big to draw, which would then be saved.
const MAX_BOARD_BYTES = 200_000;
export const MAX_SHARED_CARDS = 400;

export const sharedCards = (graphic: Graphic) =>
  typeOf(graphic.kind).layout(graphic).length + graphic.tray.items.length;

function toBase64Url(bytes: Uint8Array) {
  let text = '';
  // In chunks: String.fromCharCode takes its bytes as arguments
  for (let i = 0; i < bytes.length; i += 0x8000)
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string) {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BOARD_BYTES) {
      await reader.cancel();
      throw new Error('Too big');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

export async function shareLink(graphic: Graphic, game: GameId = 'pokemon') {
  // Parsing gives ids and cards' `kind` back
  const board = game === 'pokemon' ? graphic : { ...graphic, game };
  const json = JSON.stringify(board, (key, value) =>
    key === 'id' || (key === 'kind' && value === 'card') ? undefined : value
  );
  const packed = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'));
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = `${HASH_KEY}=${FORMAT}.${toBase64Url(packed)}`;
  return url.toString();
}

export function isShareHash(hash: string) {
  return new URLSearchParams(hash.replace(/^#/, '')).has(HASH_KEY);
}

// Null when it has none or it doesn't read (cut short, edited, or from a later format).
// Links are untrusted: parsed as strictly as a saved board. Null too for another game's
// board, since boards never mix games; a link that names no game is Pokémon's.
export async function readShareHash(
  hash: string,
  game: GameId = 'pokemon'
): Promise<Graphic | null> {
  const value = new URLSearchParams(hash.replace(/^#/, '')).get(HASH_KEY);
  const [format, data] = value?.split('.') ?? [];
  if (format !== FORMAT || !data) return null;
  try {
    const bytes = await pipe(fromBase64Url(data), new DecompressionStream('deflate-raw'));
    const board = JSON.parse(new TextDecoder().decode(bytes));
    if ((board?.game ?? 'pokemon') !== game) return null;
    const graphic = parseGraphic(board);
    if (!graphic) return null;
    return sharedCards(graphic) <= MAX_SHARED_CARDS ? graphic : null;
  } catch {
    return null;
  }
}
