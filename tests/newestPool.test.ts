import { describe, expect, it } from 'vitest';
import type { CardResult } from '../src/app/cards';
import { newestPool, previewOf } from '../src/app/newestPool';
import { POOL_PREVIEW_CARDS } from '../src/app/pools';
import { CARD_SETS } from '../src/app/sets';

const card = (name: string, i: number): CardResult => ({
  set: 'TST',
  number: String(i + 1),
  name,
  image: '',
  thumb: '',
});

describe('the newest set pool', () => {
  it('previews Megas, then other ex, then the rest, each name once', () => {
    const names = ['Oddish', 'Raikou ex', 'Mega Absol ex', 'Raikou ex', 'Mega Absol ex', 'Mew ex'];
    expect(previewOf(names.map(card)).map((c) => `${c.name} ${c.number}`)).toEqual([
      'Mega Absol ex 3',
      'Raikou ex 2',
      'Mew ex 6',
      'Oddish 1',
    ]);
  });

  it('filters to a set in the set filter, with a full preview from it', async () => {
    const pool = await newestPool();
    expect(CARD_SETS.map((s) => s.code)).toContain(pool?.filter);
    expect(pool?.cards).toHaveLength(POOL_PREVIEW_CARDS);
    expect(pool?.cards.every((c) => c.set === pool.filter)).toBe(true);
  });
});
