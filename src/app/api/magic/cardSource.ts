import { compactName, foldName, planSearch, type SearchPlan } from '../../cardNames';
import type { CardResult } from '../../cards';
import type { SearchPage } from '../../gameCards';
import type { ImportCard } from '../../importText';
import { MAGIC_SETS } from '../../magic';
import type { SearchOptions } from '../../searchOptions';
import { LOOKUP_GAP, SEARCH_GAP, scryfall, toResult, type ScryfallCard } from './scryfall';

// Every card's name, so typos, word order and punctuation are sorted out here and Scryfall
// is asked once, for names it has. Folding tens of thousands is slow enough to keep.
type Names = { names: string[]; folded: string[] };
const NAMES_FOR = 86_400_000;
let known: Promise<Names> | undefined;
let knownAt = 0;
function cardNames(): Promise<Names> {
  if (!known || Date.now() - knownAt > NAMES_FOR) {
    knownAt = Date.now();
    known = scryfall<{ data: string[] }>('/catalog/card-names', LOOKUP_GAP).then((catalog) => {
      if (!catalog) throw new Error('Scryfall has no card names');
      return { names: catalog.data, folded: catalog.data.map(foldName) };
    });
    known.catch(() => (known = undefined));
  }
  return known;
}

// Scryfall refuses a longer search
const MAX_QUERY = 1000;

// A phrase can't hold a quote, so it's searched for on each side of one
const phrase = (spelling: string) => {
  const parts = spelling.split('"').flatMap((part) => part.trim() || []);
  const terms = parts.map((part) => `name:"${part}"`);
  return terms.length > 1 ? `(${terms.join(' ')})` : (terms[0] ?? '');
};

// Only names Scryfall gave us reach the search, never what was typed, which could otherwise
// be any of its search syntax
export function nameQuery(plan: SearchPlan, names: string[], room: number): string {
  const terms = plan.asTyped
    ? plan.spellings.map(phrase)
    : // Exactly the names meant. The shortest first, being likelier, since a vague search
      // can mean more than fit. Single quotes around a name with quotes in it: Scryfall
      // doesn't take escaped ones, and none of those names has an apostrophe.
      names
        .filter(plan.matches)
        .sort((a, b) => a.length - b.length)
        .map((name) => (name.includes('"') ? `!'${name}'` : `!"${name}"`));
  let query = '';
  for (const term of new Set(terms)) {
    if (!term) continue;
    const longer = query ? `${query} or ${term}` : term;
    if (longer.length + 2 > room) break;
    query = longer;
  }
  return query && `(${query})`;
}

const NOTHING: SearchPage = { results: [], total: 0, next: null };

export async function searchCards(
  query: string,
  options: SearchOptions,
  page: number
): Promise<SearchPage> {
  // Printed cards only, not Arena's and Magic Online's own
  const filters = ['game:paper'];
  if (options.sets.length) {
    filters.push(`(${options.sets.map((code) => `e:${code.toLowerCase()}`).join(' or ')})`);
  }
  if (query) {
    const { names, folded } = await cardNames();
    const plan = planSearch(query, names, folded);
    // No name reads like "2X2 117", so it's a set and number
    if (!plan?.asTyped) {
      const card = await searchByNumber(query);
      if (card) {
        const wanted = !options.sets.length || options.sets.includes(card.set);
        return wanted ? { results: [card], total: 1, next: null } : NOTHING;
      }
    }
    if (!plan) return NOTHING;
    const name = nameQuery(plan, names, MAX_QUERY - filters.join(' ').length - 1);
    if (!name) return NOTHING;
    filters.unshift(name);
  }
  const oneSet = options.sets.length === 1;
  const params = new URLSearchParams({
    q: filters.join(' '),
    unique: 'prints',
    order: oneSet ? 'set' : 'released',
    dir: oneSet === options.reverse ? 'desc' : 'asc',
  });
  if (page > 1) params.set('page', String(page));
  const found = await scryfall<{ data: ScryfallCard[]; total_cards: number; has_more: boolean }>(
    `/cards/search?${params}`,
    SEARCH_GAP
  );
  if (!found) return NOTHING;
  return {
    results: found.data.flatMap((card) => toResult(card) ?? []),
    total: found.total_cards,
    next: found.has_more ? page + 1 : null,
  };
}

const SET_CODES = new Set(MAGIC_SETS.map((set) => set.code));
// "2X2 117", "(2X2) 117" or, as bulk import has it, "Lightning Bolt (2X2) 117"
const BY_NUMBER = /^(?:(.+)\s)?\(?([A-Z0-9]{2,8})\)?\s+([A-Z]*\d[^\s/?#]{0,9})$/i;

async function searchByNumber(query: string): Promise<CardResult | null> {
  const [, name = '', set = '', number = ''] = query.match(BY_NUMBER) ?? [];
  if (!SET_CODES.has(set.toUpperCase())) return null;
  const card = await scryfall<ScryfallCard>(
    `/cards/${set.toLowerCase()}/${encodeURIComponent(number)}`,
    LOOKUP_GAP
  );
  return card && compactName(card.name).includes(compactName(name)) ? toResult(card) : null;
}

type Identifier = { name: string; set?: string } | { set: string; collector_number: string };

// Scryfall takes a double-faced or split card's first name but not both. SP//dr is one name.
const firstName = (name: string) => name.split(/\s+\/\/\s+/)[0].trim();
const sameName = (card: ScryfallCard, name: string) => {
  const wanted = compactName(firstName(name));
  return (
    compactName(card.name) === compactName(name) || compactName(firstName(card.name)) === wanted
  );
};

async function lookup(identifiers: Identifier[]): Promise<ScryfallCard[]> {
  if (!identifiers.length) return [];
  const unique = [...new Map(identifiers.map((id) => [JSON.stringify(id), id])).values()];
  const found = await scryfall<{ data: ScryfallCard[] }>('/cards/collection', SEARCH_GAP, {
    identifiers: unique,
  });
  return found?.data ?? [];
}

// In the order asked, null for one that isn't found: first each card's own print, then for
// those without one, or whose set and number are another card's, Scryfall's usual print of
// the name
export async function importCards(cards: ImportCard[]): Promise<(CardResult | null)[]> {
  const inSet = (found: ScryfallCard[], { name, set, number }: ImportCard) =>
    found.find(
      (card) =>
        card.set === set?.toLowerCase() &&
        (!number || card.collector_number.toLowerCase() === number.toLowerCase()) &&
        sameName(card, name)
    );
  const prints = await lookup(
    cards.flatMap(({ name, set, number }) => {
      if (!set) return [];
      const code = set.toLowerCase();
      return [
        number ? { set: code, collector_number: number } : { name: firstName(name), set: code },
      ];
    })
  );
  const exact = cards.map((card) => (card.set ? inSet(prints, card) : undefined));
  const named = await lookup(
    cards.flatMap((card, i) => (exact[i] ? [] : [{ name: firstName(card.name) }]))
  );
  return cards.map((card, i) => {
    const found = exact[i] ?? named.find((other) => sameName(other, card.name));
    return found ? toResult(found) : null;
  });
}
