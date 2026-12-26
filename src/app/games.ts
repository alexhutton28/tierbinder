// Each game has its own page, with its own cards and saved boards (docs/notes/games.md)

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
  description: 'Make Pokémon TCG tier lists and graphics.',
  // From before games had pages: another key would lose everyone's boards
  storageKey: 'tierbinder-doc',
};

export const GAMES = [POKEMON];

export const gameAt = (pathname: string) =>
  GAMES.find(({ path }) => path === pathname.replace(/\/$/, ''));
