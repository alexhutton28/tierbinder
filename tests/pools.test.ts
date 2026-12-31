import { describe, expect, it } from 'vitest';
import { freshItems, loadableCards, poolsFor, type Pool } from '../src/app/pools';

const newest: Pool = { name: 'Newest', filter: 'NEW', cards: [] };
const names = (pools: Pool[]) => pools.map((pool) => pool.name);

describe('the featured pools', () => {
  it('lead with Best Decks of 2026 on a grid, and the newest set elsewhere', () => {
    expect(names(poolsFor('grid', newest))).toEqual([
      'Best Decks of 2026',
      'Newest',
      'Mega Evolution Cards',
    ]);
    expect(names(poolsFor('tier-list', newest))).toEqual([
      'Newest',
      'Best Decks of 2026',
      'Mega Evolution Cards',
    ]);
  });
});

describe('a pool with split cards', () => {
  const card = (name: string, number: string) => ({
    set: 'SET',
    number,
    name,
    image: `https://assets.tcgdex.net/${number}/high.webp`,
    thumb: `https://assets.tcgdex.net/${number}/low.webp`,
  });
  const [a, b] = [card('A', '1'), card('B', '2')];
  const split = { ...a, split: b };

  it('adds them split, keeping only what a board saves', () => {
    const [item] = freshItems([split], []);
    expect(item).toMatchObject({ kind: 'card', name: 'A', split: { name: 'B', number: '2' } });
    expect(item.split).not.toHaveProperty('thumb');
  });

  it('skips a split card only when the same two are together', () => {
    const [whole] = freshItems([split], []);
    expect(freshItems([split], [whole])).toEqual([]);
    expect(freshItems([split], freshItems([a, b], []))).toHaveLength(1);
    expect(freshItems([a, b], [whole])).toEqual([]);
  });

  it('leaves out one with either image missing', () => {
    const pool = { name: 'P', cards: [split, card('C', '3')] };
    expect(loadableCards(pool, new Set(['SET 2'])).map((c) => c.name)).toEqual(['C']);
  });
});
