// fallback-cards.json is TCGdex's English cards as `npm run tcgdex:sets` last saw them,
// with their pictures on CardCorpus (cardcorpus.com). Nothing here calls CardCorpus, and
// sets released since the file was made are missing. It's about a megabyte, so the API loads
// it on the first name search (for the names, which searches are matched to) or once TCGdex
// has failed. The build reads it too, for the first featured pool (newestPool.ts).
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

const PICTURES = 'https://img.cardcorpus.com/s1';
const picture = (id: string, width: number) => `${PICTURES}/${width}/${id}.avif`;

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

export function searchFallback(matches: (name: string) => boolean): Promise<Found[]> {
  return cardsOf(
    () => true,
    ([, name]) => matches(name)
  );
}

export async function savedNames(): Promise<string[]> {
  const cards = await fallbackCards();
  return Object.values(cards).flatMap((list) => list.map(([, name]) => name));
}

// A code's subsets too
export function fallbackSetCards(codes: string[]): Promise<Found[]> {
  return cardsOf((code) => codes.includes(code));
}

// The number may be padded or not (073 or 73)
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
