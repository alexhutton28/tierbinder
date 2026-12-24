// Read by page.tsx as the site is built, never by the browser: the card files are over a
// megabyte
import { fallbackSetCards } from './api/fallback';
import { previewSetCards } from './api/previews';
import type { CardResult } from './cards';
import { POOL_PREVIEW_CARDS, type Pool } from './pools';
import { CARD_SETS, PREVIEW_CODES } from './sets';

// Fewer cards than this is a promo or McDonald's set, not one to feature
const FULL_SET = 50;

// Mega Pokémon ex, then other ex, then the rest, each in the set's order and once by name:
// a card's later prints are its alternate art
export function previewOf(cards: CardResult[]): CardResult[] {
  const names = new Set<string>();
  const once = cards.filter(({ name }) => !names.has(name) && names.add(name));
  const rank = ({ name }: CardResult) => (!/ ex$/.test(name) ? 2 : /^Mega /.test(name) ? 0 : 1);
  return once.sort((a, b) => rank(a) - rank(b)).slice(0, POOL_PREVIEW_CARDS);
}

// The newest set in the set filter, a Japanese one being previewed included, so it changes
// when the card data is refreshed
export async function newestPool(): Promise<Pool | null> {
  for (const { code, name } of CARD_SETS) {
    const found = PREVIEW_CODES.has(code)
      ? previewSetCards([code])
      : await fallbackSetCards([code]);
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
