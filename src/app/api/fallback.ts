// The cards search and lookups fall back to while TCGdex is down or slow (cardSource.ts):
// TCGdex's English cards as `npm run tcgdex:sets` last saw them, with their pictures on
// CardCorpus (cardcorpus.com), in fallback-cards.json. They have TCGdex's codes, numbers
// and names, so results look the same; only the images come from CardCorpus's host.
// Nothing here calls CardCorpus, and sets released since the file was made are missing.
// The file is about a megabyte, so it's only loaded once TCGdex has failed.
import SETS from './tcgdex-sets.json';
import type { CardResult, Found } from './tcgdex';

// Number as printed (unpadded), TCGdex's name, CardCorpus picture id
type FallbackCard = [string, string, string];
type FallbackCards = Record<string, FallbackCard[]>;

const known: Record<string, { code: string; date: string } | null> = SETS;

let loaded: Promise<FallbackCards> | undefined;
function fallbackCards(): Promise<FallbackCards> {
  if (!loaded) {
    loaded = import('./fallback-cards.json').then((m) => m.default as never);
    // A failed load is tried again on the next request
    loaded.catch(() => (loaded = undefined));
  }
  return loaded;
}

// As previews.ts: the board's picture (or the scan's own size when smaller) and the thumbnail
const PICTURES = 'https://img.cardcorpus.com/s1';
const picture = (id: string, width: number) => `${PICTURES}/${width}/${id}.avif`;

// The cards kept from the set codes wanted, with their set's code and date
async function cardsOf(
  wanted: (code: string) => boolean,
  keep: (card: FallbackCard) => boolean = () => true
): Promise<Found[]> {
  const cards = await fallbackCards();
  return Object.entries(cards).flatMap(([id, list]) => {
    const set = known[id];
    if (!set || !wanted(set.code)) return [];
    return list.filter(keep).map(([number, name, picId]) => ({
      set: set.code,
      number,
      image: picture(picId, 960),
      thumb: picture(picId, 240),
      name,
      date: set.date,
    }));
  });
}

// Every card whose name contains the query, as TCGdex's search
export function searchFallback(query: string): Promise<Found[]> {
  const q = query.toLowerCase();
  return cardsOf(
    () => true,
    ([, name]) => name.toLowerCase().includes(q)
  );
}

// Every card in the sets with these codes (a code's subsets too)
export function fallbackSetCards(codes: string[]): Promise<Found[]> {
  return cardsOf((code) => codes.includes(code));
}

// One card by code and number, padded or not (073 or 73)
export async function lookupFallback(code: string, number: string): Promise<CardResult | null> {
  const upper = code.toUpperCase();
  const key = (n: string) => (/^\d+$/.test(n) ? String(Number(n)) : n.toUpperCase());
  const wanted = key(number);
  const [card] = await cardsOf(
    (c) => c === upper,
    ([n]) => key(n) === wanted
  );
  if (!card) return null;
  const { set, image, thumb, name } = card;
  return { set, number: card.number, image, thumb, name };
}
