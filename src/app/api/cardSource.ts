import { DEFAULT_SEARCH, type SearchOptions } from '../searchOptions';
import { compactName, planSearch } from '../cardNames';
import { CARD_SETS } from '../sets';
import { fallbackSetCards, lookupFallback, savedNames, searchFallback } from './fallback';
import {
  isPreview,
  lookupPreview,
  PREVIEW_NAMES,
  previewSetCards,
  searchPreviews,
} from './previews';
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

  const plan = planSearch(query, await cardNames());
  const matches = plan?.matches ?? (() => false);
  // No name reads like "TWM 130", so it's a set and number
  if (!plan?.asTyped) {
    const byNumber = await searchByNumber(query);
    if (byNumber) {
      const results = arranged([{ ...byNumber.card, date: '' }].filter(inSets), options);
      return { results, fallback: byNumber.fallback };
    }
  }

  let previews = searchPreviews(matches);
  const ask = (spellings: string[]) =>
    // An empty name would list every card
    onlyPreviews || !spellings[0]
      ? { answer: [], fallback: false }
      : orFallback(
          () => tcgdex.searchCards(spellings),
          () => searchFallback(matches),
          (cards) => cards.some(inSets) || previews.some(inSets)
        );

  // As typed too, for cards newer than the saved names
  const typed = asTypedSpellings(query);
  let { answer, fallback } = await ask(
    plan?.asTyped
      ? [
          ...plan.spellings,
          ...typed.filter((t) => !plan.spellings.some((s) => t.toLowerCase().includes(s))),
        ]
      : typed
  );
  if (plan && !plan.asTyped && !fallback) {
    if (answer.length) {
      // Found as typed, so the previews' guesses don't belong
      previews = [];
    } else {
      ({ answer, fallback } = await ask(plan.spellings));
      answer = answer.filter((card) => matches(card.name));
    }
  }
  const found = [...answer, ...previews];
  return { results: arranged(found.filter(inSets), options), fallback };
}

let names: Promise<string[]> | undefined;
function cardNames(): Promise<string[]> {
  names ??= savedNames().then(
    (saved) => [...new Set([...saved, ...PREVIEW_NAMES])],
    (e) => {
      // Searches still work as typed without them
      console.error('The saved names failed to load:', e);
      names = undefined;
      return [];
    }
  );
  return names;
}

// Phones type ’, and TCGdex has some names with each. A | would separate names.
function asTypedSpellings(query: string) {
  const plain = query.replaceAll('|', ' ').replaceAll('’', "'").trim();
  return [...new Set([plain, plain.replaceAll("'", '’')])];
}

const SET_CODES = new Set(CARD_SETS.map((set) => set.code));
// "TWM 130", "TWM 130/167" or, as bulk import has it, "Dragapult ex TWM 130"
const BY_NUMBER = /^(?:(.+)\s)?([A-Z0-9.-]{1,8})\s+([A-Z]*\d[A-Z0-9-]*)(?:\/[A-Z0-9]+)?$/i;

async function searchByNumber(query: string) {
  const [, name = '', set = '', number = ''] = query.match(BY_NUMBER) ?? [];
  const code = set.toUpperCase();
  if (!SET_CODES.has(code) || !tcgdex.isCardRef(code, number)) return null;
  // "charizard ex 6" isn't card 6 of the set EX, even though that's a Charizard
  if (name && code === 'EX' && set !== code) return null;
  const { card, fallback } = await lookupCard(code, number.toUpperCase());
  // Nor is "Charizard EX 4" card 4, a different Pokémon
  if (!card || !compactName(card.name).includes(compactName(name))) return null;
  return { card, fallback };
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
