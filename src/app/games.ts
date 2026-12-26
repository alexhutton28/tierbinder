// Each game has its own page, with its own cards and saved boards (docs/notes/games.md)

import type { GraphicKind } from './graphics';

export type Game = {
  name: string;
  path: string;
  title: string;
  description: string;
  // Where the page keeps its boards in localStorage
  storageKey: string;
};

export const POKEMON: Game = {
  name: 'Pokémon TCG',
  path: '/pokemon-tcg',
  title: 'Pokémon TCG Tier List Maker',
  description:
    'Make Pokémon TCG tier lists and graphics with any card, from Base Set to the newest Japanese set. Free, with no sign-up: export an image or share a link.',
  // From before games had pages: another key would lose everyone's boards
  storageKey: 'tierbinder-doc',
};

export const GAMES = [POKEMON];

// Each kind of board's address under its game's, in the type dropdown's order. A shared
// address outlives a rename here: redirect the old one in next.config.ts. Descriptions are
// what search results show under the title, so each stays under 160 characters
// (docs/notes/launch.md).
const BOARDS: { kind: GraphicKind; slug: string; title: string; description: string }[] = [
  {
    kind: 'tier-list',
    slug: 'tier-list',
    title: 'Tier List Maker',
    description:
      'Make a % tier list with any card, from Base Set to the newest set. Drag cards into your own tiers, then export an image or share a link.',
  },
  {
    kind: 'grid',
    slug: 'grid',
    title: 'Grid Maker',
    description:
      'Make a grid of % cards, like your year in decks or a binder page. Search any card, fill the slots, then export an image or share a link.',
  },
  {
    kind: 'blank',
    slug: 'canvas',
    title: 'Graphics Maker',
    description:
      'Arrange % cards and draw on a blank canvas, for deck lists, collages and more. Place any card anywhere, then export an image or share a link.',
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
