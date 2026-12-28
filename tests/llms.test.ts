import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GAMES, boardPages } from '../src/app/games';

// public/llms.txt is written by hand, so it has to keep up with the pages it links to
const llms = readFileSync(new URL('../public/llms.txt', import.meta.url), 'utf8');
const LINK = /\]\(https:\/\/www\.tierbinder\.com([^)]*)\)/g;
const siteLinks = [...llms.matchAll(LINK)].map(([, path]) => path);

describe('llms.txt', () => {
  it('starts with the site name and a summary', () => {
    expect(llms.startsWith('# TierBinder\n\n> ')).toBe(true);
  });

  it("links to every game's page and every kind of board", () => {
    for (const game of GAMES) {
      expect(siteLinks).toContain(game.path);
      for (const { path } of boardPages(game)) expect(siteLinks).toContain(path);
    }
  });

  it('links to no page that no longer exists', () => {
    const paths = GAMES.flatMap((game) => [game.path, ...boardPages(game).map(({ path }) => path)]);
    for (const path of siteLinks) expect(paths).toContain(path);
  });
});
