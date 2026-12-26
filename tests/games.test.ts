import { afterAll, describe, expect, it, vi } from 'vitest';
import nextConfig from '../next.config';
import { GAMES, POKEMON, gameAt } from '../src/app/games';
import { isShareHash, readShareHash, shareLink } from '../src/app/share';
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

  // A permanent redirect stays in browsers, so / could never become a page of its own
  it('sends the old address to Pokémon, for now', async () => {
    const redirects = await nextConfig.redirects?.();
    expect(redirects).toContainEqual({
      source: '/',
      destination: '/pokemon-tcg',
      permanent: false,
    });
  });

  it('sends the short address to Pokémon', async () => {
    const redirects = await nextConfig.redirects?.();
    expect(redirects).toContainEqual({
      source: '/ptcg',
      destination: '/pokemon-tcg',
      permanent: false,
    });
  });

  it('puts the game’s page in its share links', async () => {
    vi.stubGlobal('window', { location: { href: 'https://example.com/pokemon-tcg?utm=1' } });
    const url = new URL(await shareLink(tierList('ab')));
    expect(url.pathname).toBe('/pokemon-tcg');
    expect(isShareHash(url.hash)).toBe(true);
    expect(await readShareHash(url.hash)).not.toBeNull();
  });
});
