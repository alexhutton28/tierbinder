// Read by the Pokémon page as the site is built, never by the browser: the card files are over a
// megabyte
import { fallbackSetCards } from './api/fallback';
import { previewSetCards } from './api/previews';
import type { CardResult } from './cards';
import { POOL_PREVIEW_CARDS, type Pool } from './pools';
import { CARD_SETS, PREVIEW_CODES, type CardSet } from './sets';

// Fewer cards than this is a McDonald's or energy set, not one to feature. Promo sets can
// have more, but are dated to their era's start, so they're never the newest.
const FULL_SET = 50;

// Spares, since a card whose picture doesn't load gives its place to the next
const CANDIDATES = POOL_PREVIEW_CARDS * 2;

// Mega Pokémon ex, then other ex, then the rest, each in the set's order and once by name:
// a card's later prints are its alternate art
export function previewOf(cards: CardResult[]): CardResult[] {
  const names = new Set<string>();
  const once = cards.filter(({ name }) => !names.has(name) && names.add(name));
  const rank = ({ name }: CardResult) => (!/ ex$/.test(name) ? 2 : /^Mega /.test(name) ? 0 : 1);
  return once.sort((a, b) => rank(a) - rank(b)).slice(0, CANDIDATES);
}

// `sets` newest first
export async function pickNewest(
  sets: CardSet[],
  cardsOf: (code: string) => CardResult[] | Promise<CardResult[]>
): Promise<Pool | null> {
  for (const { code, name } of sets) {
    const found = await cardsOf(code);
    if (found.length < FULL_SET) continue;
    const cards = found.map(({ set, number, name, image, thumb }) => ({
      set,
      number,
      name,
      image,
      thumb,
    }));
    return { name, filter: code, cards: previewOf(cards) };
  }
  return null;
}

// The newest set in the set filter, a Japanese one being previewed included, so it changes
// when the card data is refreshed. An English set's cards come from the fallback's
// snapshot; npm run tcgdex:sets warns when a new set isn't in it yet, since it's skipped.
export const newestPool = () =>
  pickNewest(CARD_SETS, (code) =>
    PREVIEW_CODES.has(code) ? previewSetCards([code]) : fallbackSetCards([code])
  );
