import { compactName, isJapanese } from './cardNames';
import type { ImportCard, ImportLine } from './importText';
import { isImageHost, isProxyOnly, isUploaded } from './imageHosts';
import { DEFAULT_SEARCH, toParams, type SearchOptions } from './searchOptions';
import { PREVIEW_CODES } from './sets';

export type CardFace = {
  name: string;
  set?: string;
  number?: string;
  // On its source host (loadImage), or an image someone uploaded (uploads.ts)
  image: string;
  // Drawn whole inside the card's box rather than cropped to fill it: an uploaded image
  // kept in its own shape
  fit?: 'whole';
};

export type CardItem = CardFace & {
  id: string;
  kind: 'card';
  // The bottom card of a split card, this one being the top
  split?: CardFace;
};

export function cardLabel(item: CardItem) {
  const face = ({ name, set, number }: CardFace) =>
    set && number ? `${name} (${set} ${number})` : name;
  return item.split ? `split card: ${face(item)} over ${face(item.split)}` : face(item);
}

export function faceOf({ name, set, number, image, fit }: CardFace): CardFace {
  return { name, set, number, image, ...(fit && { fit }) };
}

// The card with a new top face, none of the old one's kept (an uploaded image's `fit`, a
// card's set and number)
export function withTop({ id, kind, split }: CardItem, face: CardFace): CardItem {
  return { id, kind, ...faceOf(face), ...(split && { split }) };
}

const isText = (value: unknown): value is string => typeof value === 'string';

export function parseCardFace(value: unknown): CardFace | null {
  const face = value as Partial<CardFace> | null | undefined;
  if (!isText(face?.name) || !isText(face.image)) return null;
  return {
    name: face.name,
    ...(isText(face.set) && { set: face.set }),
    ...(isText(face.number) && { number: face.number }),
    image: face.image,
    ...(face.fit === 'whole' && { fit: 'whole' as const }),
  };
}

// A shared board's cards travel without ids, so they get new ones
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

export const resultKey = (card: CardResult) => `${card.set} ${card.number}`;

export function toFace(card: CardResult): CardFace {
  return { name: card.name, set: card.set, number: card.number, image: card.image };
}

export function toItem(card: CardResult): CardItem {
  return { id: newId(), kind: 'card', ...toFace(card) };
}

async function resolveFace(card: ImportCard): Promise<CardFace | null> {
  if (card.set && card.number) {
    const found = await fetchCard(card.set, card.number);
    if (card.sure === false) {
      // Not searched for by name either: that's missing its end if the set was part of it
      const named =
        isJapanese(card.name) || compactName(found?.name ?? '').includes(compactName(card.name));
      return found && named ? toFace(found) : null;
    }
    if (found) return toFace(found);
  }
  // A failed search reports the card as not found, as an empty one does
  const pick = defaultPrint(await searchCards(card.name).catch(() => []), card.name);
  return pick ? toFace(pick) : null;
}

export async function resolveCard(line: ImportLine): Promise<CardItem | null> {
  const [top, bottom] = await Promise.all([
    resolveFace(line),
    line.split ? resolveFace(line.split) : null,
  ]);
  if (!top || (line.split && !bottom)) return null;
  return { id: newId(), kind: 'card', ...top, ...(bottom ? { split: bottom } : {}) };
}

// Reprints, released alongside regular sets
const SPECIAL_SETS = new Set(['30C', 'CEL']);

const plainName = (name: string) => name.trim().toLowerCase().replaceAll('’', "'");

// Search matches part of a name, so "Charizard" also finds Mega Charizard Y ex: only cards
// with exactly the name count while there are any, then those that differ
// only in punctuation or accents.
// Within a set, alt arts are numbered after the regular card, so the lowest number in the
// newest set is its usual print. Special sets, previewed Japanese sets and subset numbers
// (CC21, TG05, SV103) are skipped while a regular print exists.
export function defaultPrint(found: CardResult[], name: string): CardResult | undefined {
  const typed = compactName(name);
  const exact = found.filter((r) => plainName(r.name) === plainName(name));
  const alike = found.filter((r) => compactName(r.name) === typed);
  // -EX is how the XY era's cards are printed, but TCGdex spells some "Charizard EX"
  const older = /-ex$/i.test(name.trim()) ? alike.filter((r) => r.name.endsWith('EX')) : [];
  const spelled = older.length ? older : alike;
  // The search also corrects typos and reorders words, which an import shouldn't take as the
  // card meant. A Japanese name finds cards by their English ones.
  const partly = found.filter((r) => isJapanese(name) || compactName(r.name).includes(typed));
  const all = exact.length ? exact : spelled.length ? spelled : partly;
  const regular = all.filter(
    (r) => !SPECIAL_SETS.has(r.set) && !PREVIEW_CODES.has(r.set) && /^\d+$/.test(r.number)
  );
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
  return (
    await getSearch<{ results: CardResult[] }>('/api/search', toParams(query, options), signal)
  ).results;
}

export async function getSearch<T>(path: string, params: URLSearchParams, signal?: AbortSignal) {
  // The browser's own network errors ("Failed to fetch") aren't for people; a cancelled
  // search still throws its AbortError
  const res = await fetch(`${path}?${params}`, { signal }).catch((e) => {
    if (signal?.aborted) throw e;
    throw new Error("Couldn't Reach the Server");
  });
  // A failed search is an error, not "no cards": the route says what went wrong
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Search Failed');
  return (await res.json()) as T;
}

export function proxied(url: string) {
  return `/api/image?url=${encodeURIComponent(url)}`;
}

// Card images load straight from their hosts, sparing the site's bandwidth. They send
// `Access-Control-Allow-Origin: *` (pokemontcg.io only when asked with an Origin), so the
// board can still be exported. Every <img> of a card must ask for CORS too, so a browser
// never reuses a copy it cached without it, which would block the export. Only the card
// hosts are ever loaded (imageHosts.ts): a board link can name any address.
export const CARD_IMAGE_CORS = 'anonymous';
const LOAD_TIMEOUT = 10_000;
// ms an image that failed both ways is taken as failed before it's tried again
const RETRY_AFTER = 120_000;

// One load per image URL for the whole session
const images = new Map<string, Promise<HTMLImageElement>>();
const failed = new Map<string, ReturnType<typeof setTimeout>>();
// Set up on the first failure, so only in the browser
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
// So View shows the copy the board already has rather than trying the host again
const loadedFrom = new Map<string, string>();

const firstSrc = (url: string) => (isProxyOnly(url) ? proxied(url) : url);

// Undefined for an address that's not on a card host: it won't be loaded
export function imageSrc(url: string) {
  if (isUploaded(url)) return url;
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

// For a thumbnail's onLoad, which can come before the image is ready to draw. It stays face
// down until then (Editor.module.css).
export function markLoaded({ currentTarget: img }: { currentTarget: HTMLImageElement }) {
  const mark = () => {
    img.dataset.loaded = '';
  };
  img.decode().then(mark, mark);
}

// Only if the board has asked for it: never starts a load, nor retries a failed one
export function requestedImage(url: string) {
  return images.get(url);
}

export function loadImage(url: string) {
  let image = images.get(url);
  if (!image) {
    image = (
      isUploaded(url)
        ? load(url)
        : isImageHost(url)
          ? load(firstSrc(url))
          : Promise.reject(new Error(`Not a card host: ${url}`))
    )
      .catch((e) => (isImageHost(url) ? load(proxied(url)) : Promise.reject(e)))
      .then((img) => {
        loadedFrom.set(url, img.src);
        return img;
      })
      .catch((e) => {
        // Not straight away: a card drawn as "(no image)" doesn't redraw from a retry, so
        // an export retrying a host that's gone would wait out the loads again for nothing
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

// A few at a time, so a big import doesn't hit TCGdex all at once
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
