// Magic: The Gathering's side of gameCards.ts (docs/notes/magic.md)

import SETS from './api/magic/sets.json';
import { getSearch, toItem, type CardItem, type CardResult } from './cards';
import type { SearchPage } from './gameCards';
import { parseImport, type ImportCard, type ImportLine } from './importText';
import type { Pool } from './pools';
import { toParams, type SearchOptions } from './searchOptions';
import type { CardSet } from './sets';

export const MAGIC_SETS: CardSet[] = SETS;
const SET_CODES = new Set(MAGIC_SETS.map((set) => set.code));

export function searchMagicCards(
  query: string,
  options: SearchOptions,
  page: number,
  signal?: AbortSignal
) {
  const params = toParams(query, options);
  if (page > 1) params.set('page', String(page));
  return getSearch<SearchPage>('/api/magic/search', params, signal);
}

// Deck lists as Arena, Moxfield and Archidekt export them: "1 Lightning Bolt (2X2) 117 *F*".
// The number can be left out. A set without its parentheses must be one we know, since a
// name can end in capitals and a number.
const COUNT = /^\d{1,3}x?\s+/i;
const IN_PARENS = /^(.+?)\s+\(([A-Za-z0-9]{2,8})\)(?:\s+([^\s*]{1,10}))?(?:\s.*)?$/;
const BARE = /^(.+?)\s+([A-Z0-9]{3,8})\s+([A-Z]*\d[^\s]{0,8})$/;
// Lines naming the parts of an exported deck
const HEADING = /^(?:about|commander|companion|deck|main ?deck|sideboard|maybeboard):?$/i;

export function parseMagicLine(line: string): ImportCard | null {
  if (HEADING.test(line)) return null;
  // Some exports write Fire // Ice with one slash
  const text = line.replace(COUNT, '').replace(/\s+\/\s+/g, ' // ');
  const inParens = text.match(IN_PARENS);
  // Hazmat Suit (Used) is a card's whole name
  if (inParens && (inParens[3] || SET_CODES.has(inParens[2].toUpperCase()))) {
    const [, name, set, number] = inParens;
    return { name, set: set.toUpperCase(), ...(number && { number }) };
  }
  const bare = text.match(BARE);
  if (bare && SET_CODES.has(bare[2])) return { name: bare[1], set: bare[2], number: bare[3] };
  return { name: text };
}

// Arena heads a deck with About, then a line naming it. Emptied rather than removed, so
// problems still give the right line.
const DECK_NAME = /^(about[ \t]*\r?\n)name .*$/gim;

export const parseMagicImport = (text: string) =>
  parseImport(text.replace(DECK_NAME, '$1'), parseMagicLine);

// The most Scryfall looks up at once
export const MAX_LOOKUP = 75;

export async function resolveMagicCards(lines: ImportLine[]): Promise<(CardItem | null)[]> {
  const found: (CardResult | null)[] = [];
  // One batch at a time: Scryfall allows two a second
  for (let i = 0; i < lines.length; i += MAX_LOOKUP) {
    const cards = lines
      .slice(i, i + MAX_LOOKUP)
      .map(({ name, set, number }) => ({ name, set, number }));
    const res = await fetch('/api/magic/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cards }),
    });
    if (!res.ok) throw new Error('Import Failed');
    found.push(...((await res.json()) as { cards: (CardResult | null)[] }).cards);
  }
  return found.map((card) => card && toItem(card));
}

// By Scryfall's id for the print
const poolCard = (set: string, number: string, name: string, id: string): CardResult => {
  const image = (size: string) =>
    `https://cards.scryfall.io/${size}/front/${id[0]}/${id[1]}/${id}.jpg`;
  return { set, number, name, image: image('large'), thumb: image('normal') };
};

export const MAGIC_POOLS: Pool[] = [
  {
    // EDHREC's most played of the past two years, in its order (edhrec.com/commanders,
    // December 2026), each in the print Scryfall gives for its name
    name: 'Top Commanders',
    cards: [
      poolCard('FIC', '7', "Y'shtola, Night's Blessed", 'c7f2c2d5-e052-49e8-b5de-712858c2ea78'),
      poolCard('INR', '234', 'Edgar Markov', 'a577ba08-0aa8-45be-aa83-d5078770127c'),
      poolCard('CMM', '361', 'The Ur-Dragon', '10d42b35-844f-4a64-9981-c6118d45e826'),
      poolCard('2XM', '190', "Atraxa, Praetors' Voice", 'd0d33d52-3d28-4635-b985-51e126289259'),
      poolCard('FIN', '248', 'Vivi Ornitier', 'ecc1027a-8c07-44a0-bdde-fa2844cff694'),
      poolCard('FDN', '204', 'Krenko, Mob Boss', '824b2d73-2151-4e5e-9f05-8f63e2bdcaa9'),
      poolCard('TDC', '8', 'Teval, the Balanced Scale', 'b5d1955a-9ff0-4f8b-9af8-341371957299'),
      poolCard('LTR', '224', 'Sauron, the Dark Lord', '034e0929-b2c7-4b5f-94f2-8eaf4fb1a2a1'),
      poolCard('MH3', '290', 'Kaalia of the Vast', 'e71c8c39-3fbb-4a42-9cf6-b3224f5a56fc'),
      poolCard('TLA', '220', 'Fire Lord Azula', 'bc6146bf-f0c6-4557-af6a-74c643d5fc01'),
      poolCard('FDN', '141', 'Giada, Font of Hope', '8ae6fc26-cfad-4da8-98d9-49c27c24d293'),
      poolCard('LCC', '4', 'Pantlaza, Sun-Favored', '2524645e-b066-4351-885b-10faa8d819d7'),
      poolCard('BLC', '3', 'Ms. Bumbleflower', '42bbedc1-6b83-46b4-8b3b-a4e05ce77d87'),
      poolCard('TLA', '247', 'Toph, the First Metalbender', '70b6670f-a9fa-4d75-b0a7-c01b5071a514'),
      poolCard('EOC', '1', 'Hearthhull, the Worldseed', '6b913e79-a9f6-44d4-bb37-c4f6f66b8151'),
      poolCard('FDN', '242', 'Lathril, Blade of the Elves', '8d4e5480-a287-4a25-b855-a26dae555b1c'),
      poolCard('FIC', '2', 'Cloud, Ex-SOLDIER', '07b4e4f8-6a31-4533-be51-668ce3ddc84f'),
      poolCard('SLD', '2455', 'The Wise Mothman', 'cfb80c75-4b1b-4f25-923a-933855e7345c'),
      poolCard('DMU', '203', 'Jodah, the Unifier', 'e4b1aa1e-b4e3-4346-8937-76b312501c70'),
      poolCard('FIN', '231', 'Kefka, Court Mage', '8fcf3fbb-1ddd-437e-81c1-f5a3133f5ee8'),
    ],
  },
];
