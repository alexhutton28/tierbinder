import { describe, expect, it } from 'vitest';
import type { CardItem } from '../src/app/cards';
import { MAX_TRAY_CARDS } from '../src/app/canvas/tray';
import type { BlankCanvas } from '../src/app/graphics/blank/model';
import type { TierList } from '../src/app/graphics/tier-list/model';
import { joinCards, separateCard } from '../src/app/splits';
import { canvasWith, card, cards, rowsOf, tierList } from './boards';

const names = (items: CardItem[]) =>
  items.map((i) => (i.split ? `${i.name}/${i.split.name}` : i.name));

describe('split cards', () => {
  it('takes a card from anywhere on the board as the bottom half', () => {
    const joined = joinCards(tierList('ab', 'c'), 'a', 'c') as TierList;
    expect(rowsOf(joined)).toEqual(['ab', '', '', '']);
    expect(names(joined.tiers[0].items)).toEqual(['Card a/Card c', 'Card b']);

    const list = tierList('a');
    const withTray = { ...list, tray: { ...list.tray, items: [card('t')] } };
    const fromTray = joinCards(withTray, 'a', 't') as TierList;
    expect(names(fromTray.tiers[0].items)).toEqual(['Card a/Card t']);
    expect(fromTray.tray.items).toEqual([]);
  });

  it('leaves the board be when a card can’t be the bottom half', () => {
    const list = joinCards(tierList('abc'), 'a', 'b') as TierList;
    expect(joinCards(list, 'c', 'a')).toBe(list);
    expect(joinCards(list, 'a', 'a')).toBe(list);
    expect(joinCards(list, 'c', 'missing')).toBe(list);
  });

  it('gives both cards back side by side in the tier', () => {
    const joined = joinCards(tierList('ab', 'c'), 'a', 'c');
    const apart = separateCard(joined, 'a') as TierList;
    expect(names(apart.tiers[0].items)).toEqual(['Card a', 'Card c', 'Card b']);
    expect(new Set(apart.tiers[0].items.map((i) => i.id)).size).toBe(3);
    expect(apart.tiers[0].items.every((i) => !i.split)).toBe(true);
  });

  it('gives both back beside each other on a canvas, kept on the board', () => {
    const at = (x: number) => {
      const joined = joinCards(canvasWith(['a', x, 50], ['b', 300, 400]), 'a', 'b');
      return (separateCard(joined, 'a') as BlankCanvas).items.map((i) => [i.name, i.x, i.y]);
    };
    expect(at(100)).toEqual([
      ['Card a', 100, 50],
      ['Card b', 217, 50],
    ]);
    // No room to its right
    expect(at(1100)).toEqual([
      ['Card a', 1100, 50],
      ['Card b', 983, 50],
    ]);
  });

  it('keeps the split card when a full tray has no room for both', () => {
    const list = tierList();
    const split = { ...card('s'), split: card('x') };
    const tray = (count: number) => ({ ...list.tray, items: [split, ...cards(count)] });
    const apart = separateCard({ ...list, tray: tray(1) }, 's') as TierList;
    expect(names(apart.tray.items)).toEqual(['Card s', 'Card x', 'Card c0']);
    expect(separateCard({ ...list, tray: tray(MAX_TRAY_CARDS - 1) }, 's')).toHaveProperty('error');
  });
});
