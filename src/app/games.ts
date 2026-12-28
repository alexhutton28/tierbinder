// Each game has its own page, with its own cards and saved boards (docs/notes/games.md)

import type { GraphicKind } from './graphics';

export type GameId = 'pokemon' | 'magic';

// Plain data, since the pages hand it to the browser. What each does with cards is in
// gameCards.ts.
export type Game = {
  id: GameId;
  name: string;
  // Its short name, on the header's badge (ui/GameBadge.tsx): about four letters fit
  badge: string;
  path: string;
  title: string;
  description: string;
  // Where the page keeps its boards in localStorage
  storageKey: string;
};

export const POKEMON: Game = {
  id: 'pokemon',
  name: 'Pokémon TCG',
  badge: 'PTCG',
  path: '/pokemon-tcg',
  title: 'Pokémon TCG Tier List Maker',
  description: 'Make Pokémon TCG tier lists and graphics.',
  // From before games had pages: another key would lose everyone's boards
  storageKey: 'tierbinder-doc',
};

export const MAGIC: Game = {
  id: 'magic',
  name: 'Magic: The Gathering',
  badge: 'MTG',
  path: '/magic-the-gathering',
  title: 'Magic: The Gathering Tier List Maker',
  description: 'Make Magic: The Gathering tier lists and graphics.',
  storageKey: 'tierbinder-doc-magic',
};

export const GAMES = [POKEMON, MAGIC];

// Each kind of board's address under its game's, in the type dropdown's order. A shared
// address outlives a rename here: redirect the old one in next.config.ts.
const BOARDS: { kind: GraphicKind; slug: string; title: string; description: string }[] = [
  {
    kind: 'tier-list',
    slug: 'tier-list',
    title: 'Tier List Maker',
    description: 'Make and share % tier lists.',
  },
  {
    kind: 'grid',
    slug: 'grid',
    title: 'Grid Maker',
    description: 'Make a grid of % cards, like your year in decks.',
  },
  {
    kind: 'blank',
    slug: 'canvas',
    title: 'Graphics Maker',
    description: 'Arrange % cards and draw on a blank canvas.',
  },
];

export const boardPages = (game: Game) =>
  BOARDS.map(({ kind, slug, title, description }) => ({
    kind,
    slug,
    path: `${game.path}/${slug}`,
    title: `${game.name} ${title}`,
    description: description.replace('%', game.name),
  }));
export type BoardPage = ReturnType<typeof boardPages>[number];

export const boardPage = (game: Game, kind: GraphicKind) =>
  boardPages(game).find((page) => page.kind === kind)!;

const trimmed = (pathname: string) => pathname.replace(/\/$/, '');

// Undefined on the game's own address, which opens the kind showing last
export const boardKindAt = (game: Game, pathname: string) =>
  boardPages(game).find(({ path }) => path === trimmed(pathname))?.kind;

export const gameAt = (pathname: string) =>
  GAMES.find((game) => game.path === trimmed(pathname) || boardKindAt(game, pathname));

// Its cards' back, showing until a card's image loads
export const cardBack = (game: Game) => `/card-backs/${game.id}.webp`;
