import { DEFAULT_SEARCH, type SearchOptions } from '../searchOptions';
import { fallbackSetCards, lookupFallback, searchFallback } from './fallback';
import { isPreview, lookupPreview, previewSetCards, searchPreviews } from './previews';
import * as tcgdex from './tcgdex';
import type { CardResult, Found } from './tcgdex';

export { isCardRef, type CardResult } from './tcgdex';

// For a minute after TCGdex fails, go to the fallback first, so requests during an outage
// don't each wait out TCGdex's timeout
const DOWN_MS = 60_000;
let downUntil = 0;

async function fromFallbackIfAny<T>(
  fromFallback: () => Promise<T>,
  found: (answer: T) => boolean
): Promise<T | null> {
  const answer = await fromFallback().catch((e) => {
    console.error('The fallback failed:', e);
    return null;
  });
  return answer !== null && found(answer) ? answer : null;
}

// If the fallback fails or finds nothing too, TCGdex's error is what's thrown, so the route
// answers that it failed rather than that nothing was found. While TCGdex was just down,
// it's asked only for what the fallback doesn't have (sets newer than it).
async function orFallback<T>(
  fromTcgdex: () => Promise<T>,
  fromFallback: () => Promise<T>,
  found: (answer: T) => boolean
): Promise<{ answer: T; fallback: boolean }> {
  if (Date.now() < downUntil) {
    const answer = await fromFallbackIfAny(fromFallback, found);
    if (answer !== null) return { answer, fallback: true };
  }
  try {
    const answer = await fromTcgdex();
    downUntil = 0;
    return { answer, fallback: false };
  } catch (e) {
    downUntil = Date.now() + DOWN_MS;
    console.warn('TCGdex failed, trying the fallback:', e);
    const answer = await fromFallbackIfAny(fromFallback, found);
    if (answer === null) throw e;
    return { answer, fallback: true };
  }
}

export async function lookupCard(
  code: string,
  number: string
): Promise<{ card: CardResult | null; fallback: boolean }> {
  if (isPreview(code)) return { card: lookupPreview(code, number), fallback: false };
  const { answer, fallback } = await orFallback(
    () => tcgdex.lookupCard(code, number),
    () => lookupFallback(code, number),
    (card) => card !== null
  );
  return { card: answer, fallback };
}

// Newest first is what import's default print (defaultPrint in cards.ts) relies on
export async function searchCards(
  query: string,
  options: SearchOptions = DEFAULT_SEARCH
): Promise<{ results: CardResult[]; fallback: boolean }> {
  const hasCards = (cards: Found[]) => cards.length > 0;
  if (!query) {
    const english = options.sets.filter((code) => !isPreview(code));
    const japanese = options.sets.filter(isPreview);
    const { answer, fallback } = english.length
      ? await orFallback(
          () => tcgdex.setCards(english),
          () => fallbackSetCards(english),
          hasCards
        )
      : { answer: [], fallback: false };
    return { results: arranged([...answer, ...previewSetCards(japanese)], options), fallback };
  }
  const onlyPreviews = options.sets.length > 0 && options.sets.every(isPreview);
  const inSets = (card: Found) => !options.sets.length || options.sets.includes(card.set);
  const previews = searchPreviews(query);
  const { answer, fallback } = onlyPreviews
    ? { answer: [], fallback: false }
    : await orFallback(
        () => tcgdex.searchCards(query),
        () => searchFallback(query),
        (cards) => cards.some(inSets) || previews.some(inSets)
      );
  const found = [...answer, ...previews];
  return { results: arranged(found.filter(inSets), options), fallback };
}

function arranged(results: Found[], options: SearchOptions): CardResult[] {
  const dir = options.reverse ? -1 : 1;
  return results
    .toSorted(
      (a, b) =>
        dir *
        (b.date.localeCompare(a.date) ||
          a.set.localeCompare(b.set) ||
          // Numeric, so 2 comes before 10 and CC2 before CC10, and 230 before TG01
          a.number.localeCompare(b.number, 'en', { numeric: true }))
    )
    .map(({ set, number, image, thumb, name }) => ({ set, number, image, thumb, name }));
}
