import { describe, expect, it } from 'vitest';
import {
  MAX_TRAY_CARDS,
  defaultTray,
  importTrayCards,
  insertTrayCard,
  layoutTray,
  moveTrayCard,
  trayDropIndex,
} from '../src/app/canvas/tray';
import { typeOf } from '../src/app/graphics';
import * as canvas from '../src/app/graphics/blank/model';
import {
  MAX_TIERS,
  addTier,
  clearTier,
  dropTarget,
  layoutCards,
  moveCard,
  moveTier,
  nudgeCard,
  removeTier,
} from '../src/app/graphics/tier-list/model';
import { canvasWith, card, cards, rowsOf, tierList } from './boards';

const trayOf = (ids: string) => ({ ...defaultTray('#232b30'), items: [...ids].map(card) });
const idsOf = (tray: { items: { id: string }[] }) => tray.items.map((i) => i.id).join('');

describe('tier list', () => {
  it('moves a card within a tier and between tiers', () => {
    const list = tierList('abc', 'd');
    expect(rowsOf(moveCard(list, 'a', 0, 2))).toEqual(['bca', 'd', '', '']);
    expect(rowsOf(moveCard(list, 'a', 1, 0))).toEqual(['bc', 'ad', '', '']);
    expect(rowsOf(list)).toEqual(['abc', 'd', '', '']);
  });

  // The editor records an undo step for any new board
  it('gives back the same board when the card lands where it was', () => {
    const list = tierList('abc', 'd');
    expect(moveCard(list, 'b', 0, 1)).toBe(list);
    expect(moveCard(list, 'd', 1, 0)).toBe(list);
    expect(moveCard(list, 'missing', 0, 0)).toBe(list);
  });

  it('moves a card to the end of a tier picked for it', () => {
    const { moveCardTo } = typeOf('tier-list');
    const list = tierList('ab', 'cd');
    expect(rowsOf(moveCardTo!(list, 'a', 1) as typeof list)).toEqual(['b', 'cda', '', '']);
    expect(moveCardTo!(list, 'b', 0)).toBe(list);
  });

  it('finds a dropped card its own place when it barely moved', () => {
    const list = tierList('abc');
    for (const { item, x, y, width, height } of layoutCards(list)) {
      const to = dropTarget(list, item.id, x + width / 2 + 3, y + height / 2 + 2);
      expect(moveCard(list, item.id, to.tierIndex, to.index)).toBe(list);
    }
  });

  it('stops at the edges, and hands over to the tray past the last tier', () => {
    const list = tierList('ab', '', '', 'c');
    expect(nudgeCard(list, 'a', 'left')).toBe(list);
    expect(nudgeCard(list, 'b', 'right')).toBe(list);
    expect(nudgeCard(list, 'a', 'up')).toBe(list);
    expect(nudgeCard(list, 'c', 'down')).toBeNull();
    expect(rowsOf(nudgeCard(list, 'b', 'down')!)).toEqual(['a', 'b', '', 'c']);
  });

  it('sends a removed or cleared tier’s cards to the tray, counting those that don’t fit', () => {
    const list = tierList('ab', 'c');
    const removed = removeTier(list, 0)!;
    expect(rowsOf(removed.list)).toEqual(['c', '', '']);
    expect(idsOf(removed.list.tray)).toBe('ab');

    const full = { ...list, tray: { ...list.tray, items: cards(MAX_TRAY_CARDS - 1, 't') } };
    const cleared = clearTier(full, 0)!;
    expect(rowsOf(cleared.list)).toEqual(['', 'c', '', '']);
    expect([cleared.moved, cleared.left]).toEqual([1, 1]);
    expect(cleared.list.tray.items).toHaveLength(MAX_TRAY_CARDS);
  });

  it('keeps at least one tier and at most MAX_TIERS', () => {
    let list = tierList('a');
    while (list.tiers.length < MAX_TIERS) list = addTier(list)!;
    expect(addTier(list)).toBeNull();
    while (list.tiers.length > 1) list = removeTier(list, 1)!.list;
    expect(removeTier(list, 0)).toBeNull();
    expect(rowsOf(list)).toEqual(['a']);
  });

  it('renames unnamed tiers to letters when a fifth is added, and leaves named ones', () => {
    const names = (list: ReturnType<typeof tierList>) => list.tiers.map((t) => t.name);
    expect(names(addTier(tierList())!)).toEqual(['S', 'A', 'B', 'C', 'D']);
    const named = tierList();
    named.tiers[0].name = 'Best';
    expect(names(addTier(named)!)).toEqual(['Best', 'Solid', 'Mid', 'Fraud', 'Tier 5']);
  });

  it('moves a tier with its name, color and cards', () => {
    const list = tierList('ab', 'c', '', 'd');
    const moved = moveTier(list, 0, 2);
    expect(rowsOf(moved)).toEqual(['c', '', 'ab', 'd']);
    expect(moved.tiers[2]).toBe(list.tiers[0]);
    expect(rowsOf(moveTier(list, 3, 0))).toEqual(['d', 'ab', 'c', '']);
    expect(rowsOf(list)).toEqual(['ab', 'c', '', 'd']);
  });

  it('gives back the same board when a tier stays or has nowhere to go', () => {
    const list = tierList('ab');
    expect(moveTier(list, 1, 1)).toBe(list);
    expect(moveTier(list, 0, 4)).toBe(list);
    expect(moveTier(list, -1, 0)).toBe(list);
  });
});

describe('blank canvas', () => {
  it('moves a card to the top, kept on the board', () => {
    const board = canvasWith(['a', 100, 100], ['b', 300, 100]);
    const moved = canvas.moveCard(board, 'a', -50, 9999);
    expect(moved.items.map((i) => i.id)).toEqual(['b', 'a']);
    expect(moved.items[1]).toMatchObject({ x: 0, y: 675 - 140 });
  });

  it('gives back the same board only when neither its place nor the order changes', () => {
    const board = canvasWith(['a', 100, 100], ['b', 300, 100]);
    expect(canvas.moveCard(board, 'b', 300, 100)).toBe(board);
    expect(canvas.moveCard(board, 'a', 100, 100)).not.toBe(board);
    // Straight down, then straight across
    expect(canvas.moveCard(board, 'b', 300, 200).items[1]).toMatchObject({ x: 300, y: 200 });
    expect(canvas.moveCard(board, 'b', 200, 100).items[1]).toMatchObject({ x: 200, y: 100 });
  });

  it('nudges a card, stopping at the edges and handing over to the tray at the foot', () => {
    const board = canvasWith(['a', 0, 100]);
    const at = (next: canvas.BlankCanvas | null) => [next?.items[0].x, next?.items[0].y];
    expect(at(canvas.nudgeCard(board, 'a', 'right', false))).toEqual([canvas.NUDGE, 100]);
    expect(at(canvas.nudgeCard(board, 'a', 'up', true))).toEqual([0, 99]);
    expect(canvas.nudgeCard(board, 'a', 'left', false)).toBe(board);
    expect(canvas.nudgeCard(canvasWith(['a', 0, 675 - 140]), 'a', 'down', false)).toBeNull();
  });

  it('centers a dropped card on the pointer, and lays added cards side by side', () => {
    const dropped = canvas.dropCard(canvasWith(), card('a'), { x: 500, y: 300 });
    expect(dropped.items).toEqual([{ ...card('a'), x: 450, y: 230 }]);
    const [a, b] = [card('a'), card('b')].reduce(canvas.addCard, canvasWith()).items;
    expect(b.y).toBe(a.y);
    expect(b.x).toBeGreaterThanOrEqual(a.x + 100);
  });
});

describe('card tray', () => {
  it('moves a card, and gives back the same tray when it lands where it was', () => {
    const tray = trayOf('abc');
    expect(idsOf(moveTrayCard(tray, 'a', 2))).toBe('bca');
    expect(moveTrayCard(tray, 'b', 1)).toBe(tray);
    for (const { item, x, y, width, height } of layoutTray(tray)) {
      const point = { x: x + width / 2 + 3, y: y + height / 2 };
      expect(moveTrayCard(tray, item.id, trayDropIndex(tray, item.id, point))).toBe(tray);
    }
  });

  it('never holds more than MAX_TRAY_CARDS', () => {
    const tray = { ...trayOf(''), items: cards(MAX_TRAY_CARDS) };
    expect(insertTrayCard(tray, card('x'))).toHaveProperty('error');
    const { tray: after, errors } = importTrayCards(
      { ...tray, items: cards(MAX_TRAY_CARDS - 1) },
      cards(3, 'n')
    );
    expect(after.items).toHaveLength(MAX_TRAY_CARDS);
    expect(errors).toEqual(["2 Cards Didn't Fit (48 in the Card Tray)"]);
  });
});
