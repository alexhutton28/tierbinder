import { afterAll, describe, expect, it, vi } from 'vitest';
import nextConfig from '../next.config';
import { GRAPHIC_TYPES } from '../src/app/graphics';
import { newDoc, showing } from '../src/app/document';
import { GAMES, POKEMON, boardKindAt, boardPage, boardPages, gameAt } from '../src/app/games';
import { isShareHash, readShareHash, shareLink } from '../src/app/share';
import { SITE_DESCRIPTION, SITE_URL, scriptJson, structuredData } from '../src/app/site';
import { tierList } from './boards';

afterAll(() => vi.unstubAllGlobals());

describe('game pages', () => {
  it('keeps Pokémon boards where they were saved before games had pages', () => {
    expect(POKEMON.storageKey).toBe('tierbinder-doc');
  });

  it('never shares an address or a saved board between games', () => {
    expect(new Set(GAMES.map((g) => g.path)).size).toBe(GAMES.length);
    // Each game's backup is its key with -backup, which mustn't be another's board
    const keys = GAMES.flatMap((g) => [g.storageKey, `${g.storageKey}-backup`]);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('knows the game from the address', () => {
    expect(gameAt('/pokemon-tcg')).toBe(POKEMON);
    expect(gameAt('/pokemon-tcg/')).toBe(POKEMON);
    expect(gameAt('/somewhere')).toBeUndefined();
  });

  // Links to these are shared, so an address that changes needs a redirect
  it('gives each kind of board its own address and title', () => {
    const pages = boardPages(POKEMON);
    expect(pages.map((p) => [p.kind, p.path])).toEqual([
      ['tier-list', '/pokemon-tcg/tier-list'],
      ['grid', '/pokemon-tcg/grid'],
      ['blank', '/pokemon-tcg/canvas'],
    ]);
    expect(pages.map((p) => p.kind)).toEqual(GRAPHIC_TYPES.map((t) => t.kind));
    expect(new Set(pages.map((p) => p.title)).size).toBe(pages.length);
    for (const { kind, path } of pages) {
      expect(boardKindAt(POKEMON, `${path}/`)).toBe(kind);
      expect(gameAt(path)).toBe(POKEMON);
    }
    expect(boardKindAt(POKEMON, '/pokemon-tcg')).toBeUndefined();
    expect(gameAt('/pokemon-tcg/nothing')).toBeUndefined();
  });

  it('opens a kind of board without touching the others', () => {
    const doc = newDoc();
    const grid = showing(doc, 'grid');
    expect(grid.kind).toBe('grid');
    expect(grid.graphics['tier-list']).toBe(doc.graphics['tier-list']);
    expect(showing(showing(grid, 'tier-list'), 'grid').graphics.grid).toBe(grid.graphics.grid);
  });

  // A permanent redirect stays in browsers, so / could never become a page of its own
  it('sends the old address to Pokémon, for now', async () => {
    const [home] = (await nextConfig.redirects?.()) ?? [];
    expect(home).toEqual({ source: '/', destination: '/pokemon-tcg', permanent: false });
  });

  it('puts the game’s page in its share links', async () => {
    vi.stubGlobal('window', { location: { href: 'https://example.com/pokemon-tcg?utm=1' } });
    const url = new URL(await shareLink(tierList('ab')));
    expect(url.pathname).toBe('/pokemon-tcg');
    expect(isShareHash(url.hash)).toBe(true);
    expect(await readShareHash(url.hash)).not.toBeNull();
  });
});

describe('search listings', () => {
  // Google cuts a description off past about 160 characters
  it('describes every page in what a search result shows', () => {
    const pages = GAMES.flatMap((game) => [game, ...boardPages(game)]);
    for (const { description } of [{ description: SITE_DESCRIPTION }, ...pages]) {
      expect(description.length).toBeGreaterThan(70);
      expect(description.length).toBeLessThanOrEqual(160);
      expect(description).not.toContain('%');
    }
  });

  it('names the page’s canonical address in its structured data', () => {
    const page = boardPage(POKEMON, 'grid');
    const [site, app] = structuredData(page)['@graph'];
    expect(site).toMatchObject({ '@type': 'WebSite', name: 'TierBinder', url: `${SITE_URL}/` });
    expect(app).toMatchObject({
      '@type': 'WebApplication',
      name: page.title,
      url: `${SITE_URL}/pokemon-tcg/grid`,
      isAccessibleForFree: true,
    });
  });

  it('keeps structured data from closing its script tag', () => {
    const text = scriptJson({ name: '</script><script>alert(1)</script>' });
    expect(text).not.toContain('<');
    expect(JSON.parse(text)).toEqual({ name: '</script><script>alert(1)</script>' });
  });
});
