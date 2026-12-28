// Bulk import format. Cards before any `#` line go in the card tray, after the cards
// already there (or on the board, where the graphic says so: its `ungroupedImport`). A
// `#` line starts the next group, named by its text (`#` alone gives no name; `\n` is a
// line break). Each graphic decides what groups are: a tier list adds one
// named as a tier is to that tier, and the others fill and rename the rest. Each other line is a card, in deck-list form with an optional count:
//
//   Pikachu ex SSP 57   <- before any #: the card tray (the canvas on a blank canvas)
//   # S
//   Mew ex MEW 151
//   1 Dipplin TWM 18
//   Alakazam            <- name only: the newest regular print of exactly that name, if any
//   Dragapult ex TWM 130 / Pidgeot ex   <- a split card: top / bottom

import type { CardItem } from './cards';
import { CARD_SETS } from './sets';

// `sure` is false where the set may be the end of the name, so the card must have the name too
export type ImportCard = { name: string; set?: string; number?: string; sure?: false };
export type ImportLine = ImportCard & { line: number; split?: ImportCard };
export type ImportGroup = { name?: string; cards: ImportLine[] };
export type ResolvedGroup = { name?: string; items: CardItem[] };

const WITH_SET = /^(.+?)\s+([A-Z][A-Z0-9-]{1,7})\s+([A-Za-z0-9-]{1,8})(\/[A-Za-z0-9]+)?$/;
const SET_CODES = new Set(CARD_SETS.map((set) => set.code));

function parseCard(text: string): ImportCard {
  const match = text.trim().match(WITH_SET);
  if (!match) return { name: text.trim() };
  const [, name, set, number, total] = match;
  // "Umbreon VMAX 215/203" has no set
  if (total && !SET_CODES.has(set)) return { name: text.trim() };
  // Nor, most likely, has "Charizard EX 12/106", though EX is Expedition's code
  const sure = !total && set !== 'EX';
  return { name, set, number, ...(!sure && { sure }) };
}

// `tray` is the cards before the first `#`
export type ParsedImport = { tray: ImportLine[]; groups: ImportGroup[] };

const parsePokemonLine = (line: string) => {
  const [top, bottom] = line.replace(/^\d+\s+/, '').split(/\s+\/\s+/);
  return { ...parseCard(top), ...(bottom ? { split: parseCard(bottom) } : {}) };
};

// `parseLine` reads a card's line, null for one to leave out
export function parseImport(
  text: string,
  parseLine: (line: string) => (ImportCard & { split?: ImportCard }) | null = parsePokemonLine
): ParsedImport {
  const tray: ImportLine[] = [];
  const groups: ImportGroup[] = [];

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    if (line.startsWith('#')) {
      const name = line.slice(1).trim().replaceAll('\\n', '\n');
      groups.push(name ? { name, cards: [] } : { cards: [] });
      return;
    }
    const card = parseLine(line);
    if (card) (groups.at(-1)?.cards ?? tray).push({ ...card, line: i + 1 });
  });

  return { tray, groups };
}
