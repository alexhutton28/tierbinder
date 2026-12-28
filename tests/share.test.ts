import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Graphic } from '../src/app/graphics';
import { typeOf } from '../src/app/graphics';
import { MAX_SHARED_CARDS, isShareHash, readShareHash, shareLink } from '../src/app/share';
import { canvasWith, card, cards, tierList } from './boards';

beforeAll(() =>
  vi.stubGlobal('window', { location: { href: 'https://example.com/?utm=1#old=1' } })
);
afterAll(() => vi.unstubAllGlobals());

const hashOf = async (graphic: Graphic) => new URL(await shareLink(graphic)).hash;
const withoutIds = (graphic: Graphic | null) =>
  JSON.parse(JSON.stringify(graphic, (key, value) => (key === 'id' ? undefined : value)));

describe('share links', () => {
  it('carries the board in the hash alone', async () => {
    const url = new URL(await shareLink(tierList('ab')));
    expect(url.search).toBe('');
    expect(isShareHash(url.hash)).toBe(true);
    expect(isShareHash('#old=1')).toBe(false);
  });

  it('opens the same board, with new ids', async () => {
    const list = tierList('ab', 'c');
    list.tiers[0].name = 'Größte 😀\nTier';
    list.tiers[0].items[0].split = { name: 'Bottom', image: card('z').image };
    list.tray.items = cards(3);
    for (const board of [list, canvasWith(['a', 10, 20])]) {
      const read = await readShareHash(await hashOf(board));
      expect(withoutIds(read)).toEqual(withoutIds(board));
      const ids = typeOf(read!.kind)
        .layout(read!)
        .map((p) => p.item.id);
      expect(ids.every(Boolean)).toBe(true);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('opens a board only on its own game’s page', async () => {
    const list = tierList('ab');
    const magic = new URL(await shareLink(list, 'magic')).hash;
    expect(withoutIds(await readShareHash(magic, 'magic'))).toEqual(withoutIds(list));
    expect(await readShareHash(magic, 'pokemon')).toBeNull();
    // Pokémon's name no game, as links from before there were two don't
    const pokemon = new URL(await shareLink(list, 'pokemon')).hash;
    expect(pokemon).toBe(await hashOf(list));
    expect(withoutIds(await readShareHash(pokemon, 'pokemon'))).toEqual(withoutIds(list));
    expect(await readShareHash(pokemon, 'magic')).toBeNull();
  });

  it('refuses a link that is cut short, edited or from a later format', async () => {
    const hash = await hashOf(tierList('abcdef'));
    for (const bad of ['', '#board=', '#board=1.', '#board=1.!!!', hash.replace('=1.', '=2.')])
      expect(await readShareHash(bad)).toBeNull();
    expect(await readShareHash(hash.slice(0, -20))).toBeNull();
  });

  it('refuses a short link that unpacks into a huge board', async () => {
    const list = tierList();
    list.tiers[0].items = cards(MAX_SHARED_CARDS).map(() => card('1'));
    expect(await readShareHash(await hashOf(list))).not.toBeNull();
    list.tray.items = [card('1')];
    expect(await readShareHash(await hashOf(list))).toBeNull();

    // Few cards, but far more text than a board has
    const long = tierList('a');
    long.tiers[0].name = 'x'.repeat(200_000);
    const packed = new Blob([JSON.stringify(long)])
      .stream()
      .pipeThrough(new CompressionStream('deflate-raw'));
    const data = Buffer.from(await new Response(packed).arrayBuffer()).toString('base64url');
    expect(data.length).toBeLessThan(2_000);
    expect(await readShareHash(`#board=1.${data}`)).toBeNull();
  });
});
