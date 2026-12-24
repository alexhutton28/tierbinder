import { describe, expect, it } from 'vitest';
import { fallbackSetCards } from '../src/app/api/fallback';
import type { CardResult } from '../src/app/cards';
import { newestPool, pickNewest, previewOf } from '../src/app/newestPool';
import { POOL_PREVIEW_CARDS } from '../src/app/pools';
import { CARD_SETS } from '../src/app/sets';

const card = (name: string, i: number, set = 'TST'): CardResult => ({
  set,
  number: String(i + 1),
  name,
  image: '',
  thumb: '',
});

const set = (code: string) => ({ code, name: `Set ${code}`, date: '' });
const setOf = (sizes: Record<string, number>) => (code: string) =>
  Array.from({ length: sizes[code] ?? 0 }, (_, i) => card(`Card ${i}`, i, code));

describe('the newest set pool', () => {
  it('previews Megas, then other ex, then the rest, each name once', () => {
    const names = ['Oddish', 'Raikou ex', 'Mega Absol ex', 'Raikou ex', 'Mega Absol ex', 'Mew ex'];
    expect(previewOf(names.map((n, i) => card(n, i))).map((c) => `${c.name} ${c.number}`)).toEqual([
      'Mega Absol ex 3',
      'Raikou ex 2',
      'Mew ex 6',
      'Oddish 1',
    ]);
  });

  it('has spare cards for any that fail to load', () => {
    expect(previewOf(setOf({ A: 60 })('A')).length).toBeGreaterThan(POOL_PREVIEW_CARDS);
  });

  it('takes the first set, skipping small ones', async () => {
    const pick = (sizes: Record<string, number>) =>
      pickNewest([set('A'), set('B'), set('C')], setOf(sizes));
    expect((await pick({ A: 100, B: 100 }))?.filter).toBe('A');
    expect((await pick({ A: 15, B: 100, C: 100 }))?.filter).toBe('B');
    expect(await pick({ A: 15 })).toBeNull();
  });

  it('works with an English set from the snapshot', async () => {
    const pool = await pickNewest([{ ...set('DLR'), name: 'Delta Reign' }], (code) =>
      fallbackSetCards([code])
    );
    expect(pool).toMatchObject({ name: 'Delta Reign', filter: 'DLR' });
    expect(pool?.cards[0].name).toMatch(/^Mega .* ex$/);
  });

  it('is the newest listed set that has its cards', async () => {
    const pool = await newestPool();
    const at = CARD_SETS.findIndex((s) => s.code === pool?.filter);
    expect(at).toBeGreaterThanOrEqual(0);
    for (const newer of CARD_SETS.slice(0, at)) {
      expect((await fallbackSetCards([newer.code])).length).toBeLessThan(50);
    }
    expect(pool?.cards.every((c) => c.set === pool.filter)).toBe(true);
  });
});
