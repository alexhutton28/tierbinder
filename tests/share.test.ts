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
    list.tiers[0].items.push(card('1'));
    expect(await readShareHash(await hashOf(list))).toBeNull();
  });
});
