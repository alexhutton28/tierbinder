import { describe, expect, it } from 'vitest';
import type { Graphic } from '../src/app/graphics';
import { moveCard, addTier, moveTier } from '../src/app/graphics/tier-list/model';
import { cardIds, cardsAndInk, toolSettings, toolsOnly } from '../src/app/history';
import { canvasWith, card, tierList } from './boards';

const sameCards = (a: Graphic, b: Graphic) => cardsAndInk(a) === cardsAndInk(b);

describe('what undo compares', () => {
  it('tells card, tier and ink changes from settings changes', () => {
    const list = tierList('ab');
    expect(sameCards(list, { ...list, background: '#000000' })).toBe(true);
    expect(sameCards(list, moveCard(list, 'a', 0, 1))).toBe(false);
    // Even with no cards to move
    const empty = tierList();
    expect(sameCards(empty, addTier(empty)!)).toBe(false);
    expect(sameCards(empty, moveTier(empty, 0, 1))).toBe(false);
    expect(sameCards(list, { ...list, tray: { ...list.tray, items: [card('t')] } })).toBe(false);

    const canvas = canvasWith(['a', 1, 1]);
    const stroke = { id: 's', tool: 'pen' as const, color: '#000000', width: 1, points: [1, 1] };
    expect(sameCards(canvas, canvasWith(['a', 2, 1]))).toBe(false);
    expect(sameCards(canvas, { ...canvas, strokes: [stroke] })).toBe(false);
  });

  it('counts an unchanged tray in a new board as no change', () => {
    const list = tierList('a');
    expect(toolsOnly(list, { ...list, tray: list.tray })).toBe(true);
    expect(toolsOnly(list, { ...list, tray: { ...list.tray } })).toBe(false);
  });

  it('leaves the pen’s settings out', () => {
    const canvas = canvasWith();
    expect(toolsOnly(canvas, { ...canvas, penColor: '#ffffff', penWidth: 3 })).toBe(true);
    expect(toolsOnly(canvas, { ...canvas, background: '#000000' })).toBe(false);
    expect(Object.keys(toolSettings(canvas))).toEqual(['penColor', 'penWidth', 'eraserWidth']);
  });

  it('finds cards on the board and in the tray', () => {
    const list = tierList('ab');
    expect(cardIds({ ...list, tray: { ...list.tray, items: [card('t')] } })).toEqual(
      new Set(['a', 'b', 't'])
    );
  });
});
