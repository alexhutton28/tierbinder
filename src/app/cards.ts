// Cards, shared by every graphic: the card types saved in documents, and the client side
// of card sourcing (lookups and search through our API routes, and image loading straight
// from the card hosts, with our image proxy as the backup).

import type { ImportCard, ImportLine } from './importText';
import { isImageHost, isProxyOnly } from './imageHosts';
import { DEFAULT_SEARCH, toParams, type SearchOptions } from './searchOptions';
import { PREVIEW_CODES } from './sets';

// One printed card
export type CardFace = {
  name: string;
  set?: string;
  number?: string;
  // Full-size image on its source host (loadImage)
  image: string;
};

export type CardItem = CardFace & {
  id: string;
  kind: 'card';
  // A split card: the top halves of this card (top) and `split` (bottom)
  split?: CardFace;
};

// A card as screen readers hear it: its name, set and number, and a split card's halves
export function cardLabel(item: CardItem) {
  const face = ({ name, set, number }: CardFace) =>
    set && number ? `${name} (${set} ${number})` : name;
  return item.split ? `split card: ${face(item)} over ${face(item.split)}` : face(item);
}

export function faceOf({ name, set, number, image }: CardFace): CardFace {
  return { name, set, number, image };
}

const isText = (value: unknown): value is string => typeof value === 'string';

// A card face from a saved or shared board, or null when it isn't one: a name and an image
// are required, its set and number kept when they're text
export function parseCardFace(value: unknown): CardFace | null {
  const face = value as Partial<CardFace> | null | undefined;
  if (!isText(face?.name) || !isText(face.image)) return null;
  return {
    name: face.name,
    ...(isText(face.set) && { set: face.set }),
    ...(isText(face.number) && { number: face.number }),
    image: face.image,
  };
}

// A card on a board, or null: its face, its bottom half's when it's a split card (both must
// parse), and its id, or a new one (a shared board's cards travel without theirs)
export function parseCardItem(value: unknown): CardItem | null {
  const face = parseCardFace(value);
  if (!face) return null;
  const item = value as Partial<CardItem>;
  const split = item.split === undefined ? undefined : parseCardFace(item.split);
  if (split === null) return null;
  return {
    ...face,
    id: isText(item.id) && item.id ? item.id : newId(),
    kind: 'card',
    ...(split && { split }),
  };
}

// Ids for cards and the other parts of a document
export function newId() {
  return Math.random().toString(36).slice(2, 10);
}

export type CardResult = {
  set: string;
  number: string;
  image: string;
  thumb: string;
  name: string;
};

export function toFace(card: CardResult): CardFace {
  return { name: card.name, set: card.set, number: card.number, image: card.image };
}

export function toItem(card: CardResult): CardItem {
  return { id: newId(), kind: 'card', ...toFace(card) };
}

async function resolveFace(card: ImportCard): Promise<CardFace | null> {
  if (card.set && card.number) {
    const found = await fetchCard(card.set, card.number);
    if (found) return toFace(found);
  }
  // A failed search reports the card as not found, as an empty one does
  const pick = defaultPrint(await searchCards(card.name).catch(() => []));
  return pick ? toFace(pick) : null;
}

// Looks up a bulk import line. A split card needs both halves found.
export async function resolveCard(line: ImportLine): Promise<CardItem | null> {
  const [top, bottom] = await Promise.all([
    resolveFace(line),
    line.split ? resolveFace(line.split) : null,
  ]);
  if (!top || (line.split && !bottom)) return null;
  return { id: newId(), kind: 'card', ...top, ...(bottom ? { split: bottom } : {}) };
}

// Special sets of reprints, released alongside regular sets
const SPECIAL_SETS = new Set(['30C', 'CEL']);

// Search results come newest set first. Within a set, alt arts are numbered after the
// regular card, so the lowest number in the newest set is its usual print. Special
// sets, previewed Japanese sets and subset numbers (CC21, TG05, SV103) are skipped while
// a regular print exists, and previews while any English print does.
function defaultPrint(all: CardResult[]) {
  const regular = all.filter(
    (r) => !SPECIAL_SETS.has(r.set) && !PREVIEW_CODES.has(r.set) && /^\d+$/.test(r.number)
  );
  // Else any English print before a preview
  const english = all.filter((r) => !PREVIEW_CODES.has(r.set));
  const results = regular.length ? regular : english.length ? english : all;
  const newest = results.filter((r) => r.set === results[0]?.set);
  const number = (r: CardResult) => parseInt(r.number, 10) || Infinity;
  return newest.sort((a, b) => number(a) - number(b))[0];
}

export async function fetchCard(set: string, number: string): Promise<CardResult | null> {
  const params = new URLSearchParams({ set, number });
  const res = await fetch(`/api/card?${params}`);
  return res.ok ? res.json() : null;
}

export async function searchCards(
  query: string,
  options: SearchOptions = DEFAULT_SEARCH,
  signal?: AbortSignal
): Promise<CardResult[]> {
  // The browser's own network errors ("Failed to fetch") aren't for people; a cancelled
  // search still throws its AbortError
  const res = await fetch(`/api/search?${toParams(query, options)}`, { signal }).catch((e) => {
    if (signal?.aborted) throw e;
    throw new Error("Couldn't Reach the Server");
  });
  // A failed search is an error, not "no cards": the route says what went wrong
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Search Failed');
  return (await res.json()).results;
}

export function proxied(url: string) {
  return `/api/image?url=${encodeURIComponent(url)}`;
}

// Card images load straight from their hosts, sparing the site's bandwidth: they send
// `Access-Control-Allow-Origin: *` (pokemontcg.io only when asked with an Origin, which a
// CORS load sends), so the board can still be exported. A load that fails, or takes longer
// than LOAD_TIMEOUT, is retried once through our proxy (/api/image), which fetches the
// same image from our own origin (or, for the old addresses of pokemon-tcg-data's images, the
// same card's on CardCorpus: those only ever load through it, `isProxyOnly`). Every <img> of a card asks for CORS too
// (`crossOrigin="anonymous"`, CARD_IMAGE_CORS), so a browser never reuses a copy it cached
// without it, which would block the export. Only the card hosts are ever loaded
// (imageHosts.ts): a board link naming any other address gets the card's "no image".
export const CARD_IMAGE_CORS = 'anonymous';
const LOAD_TIMEOUT = 10_000;
// How long an image that failed both ways is taken as failed before it's tried again
const RETRY_AFTER = 120_000;

// One load per image URL for the whole session
const images = new Map<string, Promise<HTMLImageElement>>();
// The ones that failed both ways, each with the timer that lets it be tried again
const failed = new Map<string, ReturnType<typeof setTimeout>>();
// Back online, every failed image may be tried again straight away (set up on the first
// failure, so only in the browser)
let watchingOnline = false;
function forgetFailed() {
  if (watchingOnline) return;
  watchingOnline = true;
  window.addEventListener('online', () => {
    for (const [url, timer] of failed) {
      clearTimeout(timer);
      images.delete(url);
    }
    failed.clear();
  });
}
// Where each loaded one came from (its host, or the proxy), so View shows the copy the
// board already has rather than trying the host again
const loadedFrom = new Map<string, string>();

// Where to load a card image from first: its own address or the proxy
const firstSrc = (url: string) => (isProxyOnly(url) ? proxied(url) : url);

// The address a card image loaded from, once it has; else where it would load from first if
// it's on a card host, or nothing (it won't be loaded)
export function imageSrc(url: string) {
  return loadedFrom.get(url) ?? (isImageHost(url) ? firstSrc(url) : undefined);
}

function load(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new window.Image();
    const fail = () => {
      clearTimeout(timer);
      img.onload = img.onerror = null;
      img.src = '';
      reject(new Error(`Image failed: ${src}`));
    };
    const timer = setTimeout(fail, LOAD_TIMEOUT);
    img.crossOrigin = CARD_IMAGE_CORS;
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = fail;
    img.src = src;
  });
}

export function loadImage(url: string) {
  let image = images.get(url);
  if (!image) {
    image = (
      isImageHost(url) ? load(firstSrc(url)) : Promise.reject(new Error(`Not a card host: ${url}`))
    )
      .catch((e) => (isImageHost(url) ? load(proxied(url)) : Promise.reject(e)))
      .then((img) => {
        loadedFrom.set(url, img.src);
        return img;
      })
      .catch((e) => {
        // A later load can try again, but not straight away: a card drawn as "(no image)"
        // doesn't redraw from a retry, so an export retrying a host that's gone would
        // wait out the loads again for nothing. Coming back online retries at once.
        forgetFailed();
        failed.set(
          url,
          setTimeout(() => {
            images.delete(url);
            failed.delete(url);
          }, RETRY_AFTER)
        );
        throw e;
      });
    images.set(url, image);
  }
  return image;
}

// Runs tasks a few at a time so a big import doesn't hit TCGdex all at once
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}
