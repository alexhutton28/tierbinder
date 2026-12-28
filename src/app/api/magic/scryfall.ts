// The Scryfall API (scryfall.com/docs/api) is free and needs no key. It asks for a
// User-Agent and Accept header, and at most two searches or bulk lookups a second and ten of
// anything else, or it blocks the caller. Its image host has no limit.
import type { CardResult } from '../../cards';

export type ScryfallCard = {
  name: string;
  set: string;
  collector_number: string;
  image_status: string;
  image_uris?: Images;
  card_faces?: { name: string; image_uris?: Images }[];
};
type Images = { normal: string; large: string };

const API = 'https://api.scryfall.com';
export const USER_AGENT = 'TierBinder/1.0';
const HEADERS = {
  'User-Agent': USER_AGENT,
  Accept: 'application/json;q=0.9,*/*;q=0.8',
};
const TIMEOUT_MS = 10_000;
// In seconds
const REVALIDATE = 86400;

// ms between requests: each server instance keeps its own time, so it's a courtesy that
// caching mostly makes unneeded rather than a guarantee
export const SEARCH_GAP = 500;
export const LOOKUP_GAP = 100;
const LONGEST_WAIT = 5_000;
// How long to leave Scryfall alone after it says to slow down, when it doesn't say
const BACK_OFF = 30_000;

export class Busy extends Error {}

let nextTurn = 0;
let blockedUntil = 0;
async function turn(gap: number) {
  const now = Date.now();
  if (now < blockedUntil) throw new Busy('Waiting, as Scryfall asked');
  const at = Math.max(now, nextTurn);
  if (at - now > LONGEST_WAIT) throw new Busy('Too many Scryfall requests waiting');
  nextTurn = at + gap;
  if (at > now) await new Promise((resolve) => setTimeout(resolve, at - now));
  // Told to stop while this one waited
  if (Date.now() < blockedUntil) throw new Busy('Waiting, as Scryfall asked');
}

// Null for a 404, which is also how a search that finds nothing answers
export async function scryfall<T>(path: string, gap: number, body?: unknown): Promise<T | null> {
  await turn(gap);
  const res = await fetch(`${API}${path}`, {
    ...(body === undefined
      ? { headers: HEADERS, next: { revalidate: REVALIDATE } }
      : {
          method: 'POST',
          headers: { ...HEADERS, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          cache: 'no-store' as const,
        }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 404) return null;
  if (res.status === 429) {
    const seconds = Number(res.headers.get('Retry-After'));
    blockedUntil = Date.now() + (seconds > 0 ? seconds * 1000 : BACK_OFF);
    throw new Busy('Scryfall asked to slow down');
  }
  if (!res.ok) throw new Error(`Scryfall ${path}: ${res.status}`);
  return res.json();
}

// A double-faced card's images are on its faces; it's shown, and named, by its front
export function toResult(card: ScryfallCard): CardResult | null {
  const front = card.image_uris ? card : card.card_faces?.[0];
  // A placeholder is a card back with "not yet available" on it
  if (!front?.image_uris || ['missing', 'placeholder'].includes(card.image_status)) return null;
  return {
    set: card.set.toUpperCase(),
    number: card.collector_number,
    name: front.name,
    image: front.image_uris.large,
    thumb: front.image_uris.normal,
  };
}
