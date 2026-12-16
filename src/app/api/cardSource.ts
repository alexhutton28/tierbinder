// Card lookups and searches, from TCGdex (tcgdex.ts) and the Japanese sets previewed until
// their English release (previews.ts), with the search's set filter and order applied.
// While TCGdex fails or times out, English cards come from the snapshot in fallback.ts,
// and the answer says so (`fallback`), for the routes to cache it only briefly.
// Cards are by their official set codes.
import { DEFAULT_SEARCH, type SearchOptions } from '../searchOptions';
import { fallbackSetCards, lookupFallback, searchFallback } from './fallback';
import { isPreview, lookupPreview, previewSetCards, searchPreviews } from './previews';
import * as tcgdex from './tcgdex';
import type { CardResult, Found } from './tcgdex';

export { isCardRef, type CardResult } from './tcgdex';

// For a minute after TCGdex fails, this server goes to the fallback first, so requests
// during an outage don't each wait out TCGdex's timeout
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

// TCGdex's answer, or the fallback's while TCGdex fails. Only TCGdex failing falls back,
// not its finding nothing; if the fallback fails or finds nothing too, TCGdex's error is
// what's thrown, so the route answers that it failed rather than that nothing was found.
// While TCGdex was just down, the fallback answers first, and TCGdex is asked only for
// what the fallback doesn't have (sets newer than it).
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

// Newest set first unless reversed, only from the sets asked for. Newest first is what
// import's default print (defaultPrint in cards.ts) relies on. With no name, every card in
// the sets asked for.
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
  // Only preview sets ticked: answered without TCGdex
  const onlyPreviews = options.sets.length > 0 && options.sets.every(isPreview);
  const inSets = (card: Found) => !options.sets.length || options.sets.includes(card.set);
  const previews = searchPreviews(query);
  const { answer, fallback } = onlyPreviews
    ? { answer: [], fallback: false }
    : await orFallback(
        () => tcgdex.searchCards(query),
        () => searchFallback(query),
        // Found in the sets asked for, or in a preview set
        (cards) => cards.some(inSets) || previews.some(inSets)
      );
  const found = [...answer, ...previews];
  return { results: arranged(found.filter(inSets), options), fallback };
}

// Newest set first, then by set code and lowest number first. Reversed, all of it flips:
// oldest set first, each from its highest number down.
function arranged(results: Found[], options: SearchOptions): CardResult[] {
  const dir = options.reverse ? -1 : 1;
  return results
    .toSorted(
      (a, b) =>
        dir *
        (b.date.localeCompare(a.date) ||
          a.set.localeCompare(b.set) ||
          // Numbers in order, with letters after: 2 before 10, CC2 before CC10, and
          // 230 before TG01
          a.number.localeCompare(b.number, 'en', { numeric: true }))
    )
    .map(({ set, number, image, thumb, name }) => ({ set, number, image, thumb, name }));
}
