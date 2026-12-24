import { describe, expect, it } from 'vitest';
import { importCards } from '../src/app/graphics/tier-list/model';
import { typeOf } from '../src/app/graphics';
import { parseImport } from '../src/app/importText';
import { canvasWith, cards, rowsOf, tierList } from './boards';

describe('bulk import text', () => {
  it('reads the format documented in importText.ts', () => {
    const text = [
      'Pikachu ex SSP 57',
      '# Goated',
      '1 Dipplin TWM 18',
      'Alakazam',
      '',
      '#',
      'Dragapult ex TWM 130 / Pidgeot ex',
      '# Two\\nLines',
    ].join('\r\n');
    expect(parseImport(text)).toEqual({
      tray: [{ name: 'Pikachu ex', set: 'SSP', number: '57', line: 1 }],
      groups: [
        {
          name: 'Goated',
          cards: [
            { name: 'Dipplin', set: 'TWM', number: '18', line: 3 },
            { name: 'Alakazam', line: 4 },
          ],
        },
        {
          cards: [
            {
              name: 'Dragapult ex',
              set: 'TWM',
              number: '130',
              split: { name: 'Pidgeot ex' },
              line: 7,
            },
          ],
        },
        { name: 'Two\nLines', cards: [] },
      ],
    });
  });

  it('doesn’t take part of a name for a set', () => {
    expect(parseImport('Mr. Mime\nMewtwo VMAX').tray).toEqual([
      { name: 'Mr. Mime', line: 1 },
      { name: 'Mewtwo VMAX', line: 2 },
    ]);
  });
});

describe('importing into a tier list', () => {
  it('fills tiers in order after their cards, adding and naming tiers', () => {
    const groups = ['x', 'y', 'z', 'v', 'w'].map((p) => ({ name: p, items: cards(1, p) }));
    const { graphic, errors } = importCards(tierList('a'), groups);
    expect(rowsOf(graphic)).toEqual(['ax0', 'y0', 'z0', 'v0', 'w0']);
    expect(graphic.tiers.map((t) => t.name)).toEqual(['x', 'y', 'z', 'v', 'w']);
    expect(errors).toEqual([]);
  });

  it('says when there are more groups than tiers can be', () => {
    const { graphic, errors } = importCards(tierList(), Array(9).fill({ items: [] }));
    expect(graphic.tiers).toHaveLength(8);
    expect(errors).toHaveLength(1);
  });
});

it('imports every group onto a blank canvas', () => {
  const groups = [{ items: cards(2, 'x') }, { name: 'y', items: cards(1, 'y') }];
  const { graphic } = typeOf('blank').importCards(canvasWith(['a', 1, 1]), groups);
  expect(graphic).toMatchObject({ items: ['a', 'x0', 'x1', 'y0'].map((id) => ({ id })) });
});
