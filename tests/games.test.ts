import { afterAll, describe, expect, it, vi } from 'vitest';
import nextConfig from '../next.config';
import { GRAPHIC_TYPES } from '../src/app/graphics';
import { MAX_TRAY_CARDS } from '../src/app/canvas/tray';
import { newDoc, showing } from '../src/app/document';
import { gameCards } from '../src/app/gameCards';
import {
  GAMES,
  MAGIC,
  POKEMON,
  boardKindAt,
  boardPage,
  boardPages,
  gameAt,
} from '../src/app/games';
import { isShareHash, readShareHash, shareLink } from '../src/app/share';
import { OLD_HOSTS, SITE_DESCRIPTION, SITE_URL, scriptJson, structuredData } from '../src/app/site';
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

  it('gives Magic its own addresses and saved boards', () => {
    expect(MAGIC.storageKey).toBe('tierbinder-doc-magic');
    expect(gameAt('/magic-the-gathering')).toBe(MAGIC);
    expect(boardPages(MAGIC).map((p) => p.path)).toEqual([
      '/magic-the-gathering/tier-list',
      '/magic-the-gathering/grid',
      '/magic-the-gathering/canvas',
    ]);
  });

  it('gives each game its own sets and pools', () => {
    const [pokemon, magic] = [POKEMON, MAGIC].map((game) => gameCards(game.id));
    const names = (pools: { name: string }[]) => pools.map((pool) => pool.name);
    expect(names(magic.pools)).toEqual(['Top Commanders', 'Game Changers']);
    expect(names(pokemon.pools)).not.toContain('Top Commanders');
    expect(magic.pools.map((pool) => pool.cards.length)).toEqual([20, 40]);
    for (const { cards } of magic.pools) {
      expect(cards.length).toBeLessThanOrEqual(MAX_TRAY_CARDS);
      expect(new Set(cards.map((card) => card.name)).size).toBe(cards.length);
      // The set list has no digital-only sets, whose prints the search can't find
      const listed = new Set(magic.sets.map((set) => set.code));
      expect(cards.filter((card) => !listed.has(card.set))).toEqual([]);
    }
    expect(magic.sets.find((s) => s.code === 'LEA')?.name).toBe('Limited Edition Alpha');
    expect(magic.sets).not.toBe(pokemon.sets);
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
    const home = (await nextConfig.redirects?.())?.find(({ source }) => source === '/');
    expect(home).toEqual({ source: '/', destination: '/pokemon-tcg', permanent: false });
  });

  it('sends the short address to Pokémon', async () => {
    expect(await nextConfig.redirects?.()).toContainEqual({
      source: '/ptcg',
      destination: '/pokemon-tcg',
      permanent: false,
    });
  });

  // Next matches a `has` value as new RegExp(`^${value}$`) against the host
  it('moves only the old addresses to the real one, for good', async () => {
    const redirects = (await nextConfig.redirects?.()) ?? [];
    const movedFrom = (host: string) =>
      redirects.filter(({ has }) =>
        has?.some((item) => item.type === 'host' && new RegExp(`^${item.value}$`).test(host))
      );
    for (const host of OLD_HOSTS) {
      expect(movedFrom(host)).toEqual([
        expect.objectContaining({
          source: '/:path*',
          destination: `${SITE_URL}/:path*`,
          permanent: true,
        }),
      ]);
    }
    for (const host of [
      new URL(SITE_URL).host,
      'tierbinder.com',
      'tierbinder-git-main-alex-huttons-projects.vercel.app',
      'tierbinder-abc123-alex-huttons-projects.vercel.app',
      'tierbinderxbig-a.fun',
    ]) {
      expect(movedFrom(host)).toEqual([]);
    }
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
      expect(description).toMatch(/free, with no sign-up/i);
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
