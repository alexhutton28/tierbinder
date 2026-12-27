// What each game's page does with cards: where they're searched for, its sets and pools, and
// how bulk import reads and finds them. Kept out of `Game`, which the server hands to the
// browser as plain data.

import { mapLimit, resolveCard, searchCards, type CardItem, type CardResult } from './cards';
import type { GameId } from './games';
import type { GraphicKind } from './graphics';
import { parseImport, type ImportLine, type ParsedImport } from './importText';
import {
  MAGIC_POOLS,
  MAGIC_SETS,
  parseMagicImport,
  resolveMagicCards,
  searchMagicCards,
} from './magic';
import { FEATURED_POOLS, type Pool } from './pools';
import type { SearchOptions } from './searchOptions';
import { CARD_SETS, type CardSet } from './sets';

// `next` is the page to ask for next, null at the end; `total` counts every page's cards
export type SearchPage = { results: CardResult[]; total: number; next: number | null };

export type GameCards = {
  search: (
    query: string,
    options: SearchOptions,
    page: number,
    signal?: AbortSignal
  ) => Promise<SearchPage>;
  sets: CardSet[];
  // Under the newest set's, which the page passes the editor
  pools: Pool[];
  // Whether cards can be cut to their top halves: split cards, and Top Halves Only
  halves: boolean;
  parseImport: (text: string) => ParsedImport;
  // In the lines' order, null for one that isn't found
  resolveCards: (lines: ImportLine[]) => Promise<(CardItem | null)[]>;
  importExamples: Record<GraphicKind, string>;
};

const POKEMON_IMPORT =
  'Pikachu ex SSP 57\n# S\nMew ex MEW 151\nAlakazam\n# A\nDragapult ex TWM 130';
const MAGIC_IMPORT =
  'Sol Ring\n# S\nLightning Bolt (2X2) 117\n1 Counterspell\n# A\nLlanowar Elves (FDN) 227';

const CARDS: Record<GameId, GameCards> = {
  pokemon: {
    search: async (query, options, _page, signal) => {
      const results = await searchCards(query, options, signal);
      return { results, total: results.length, next: null };
    },
    sets: CARD_SETS,
    pools: FEATURED_POOLS,
    halves: true,
    parseImport: (text) => parseImport(text),
    resolveCards: (lines) => mapLimit(lines, 4, resolveCard),
    importExamples: {
      'tier-list': POKEMON_IMPORT,
      grid: 'Pikachu ex SSP 57\nMew ex MEW 151\nAlakazam\n# Jul\nDragapult ex TWM 130',
      blank: POKEMON_IMPORT,
    },
  },
  magic: {
    search: searchMagicCards,
    sets: MAGIC_SETS,
    pools: MAGIC_POOLS,
    // Scryfall's image rules forbid cropping off a card's artist and copyright line, which
    // showing only its top half does
    halves: false,
    parseImport: parseMagicImport,
    resolveCards: resolveMagicCards,
    importExamples: {
      'tier-list': MAGIC_IMPORT,
      grid: 'Sol Ring\nLightning Bolt (2X2) 117\n1 Counterspell\n# Jul\nLlanowar Elves (FDN) 227',
      blank: MAGIC_IMPORT,
    },
  },
};

export const gameCards = (game: GameId) => CARDS[game];
