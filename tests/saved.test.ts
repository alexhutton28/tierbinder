import { describe, expect, it } from 'vitest';
import { MAX_TRAY_CARDS } from '../src/app/canvas/tray';
import { currentGraphic, newDoc, parseGraphic, parseSaved } from '../src/app/document';
import { isImageHost } from '../src/app/imageHosts';
import { canvasWith, card, cards, create, kinds, rowsOf, throughJson, tierList } from './boards';

describe('saved boards', () => {
  it.each(kinds)('reads back a new %s exactly', (kind) => {
    const board = create(kind);
    expect(parseGraphic(throughJson(board))).toEqual(board);
  });

  it('reads back a board with everything on it', () => {
    const list = tierList('ab', '', 'c');
    list.tiers[0].items[0].split = {
      name: 'Bottom',
      set: 'TWM',
      number: '130',
      image: card('z').image,
    };
    list.tray = { enabled: true, color: '#ffffff', items: cards(3) };
    const canvas = {
      ...canvasWith(['a', 10, 20], ['b', 300, 40]),
      strokes: [
        { id: 's', tool: 'pen' as const, color: '#12171a', width: 4, points: [1, 2, 3, 4] },
      ],
    };
    const doc = {
      version: 3 as const,
      kind: 'blank' as const,
      graphics: { 'tier-list': list, blank: canvas },
    };
    expect(parseSaved(throughJson(doc))).toEqual(doc);
  });

  it('converts versions 1 and 2', () => {
    const list = tierList('ab');
    for (const old of [
      { version: 1, ...list },
      { version: 2, graphic: list },
    ]) {
      const doc = parseSaved(throughJson(old))!;
      expect(doc.version).toBe(3);
      expect(currentGraphic(doc)).toEqual(list);
    }
  });

  it('fills in settings an older board doesn’t have', () => {
    const { kind, tiers } = tierList('a');
    const { background, shape, tray, labelWidth } = tierList();
    expect(parseGraphic(throughJson({ kind, tiers }))).toMatchObject({
      background,
      shape,
      tray,
      labelWidth,
    });
  });

  it('keeps the other board when one can’t be read', () => {
    const doc = parseSaved({
      version: 3,
      kind: 'blank',
      graphics: { blank: { kind: 'blank' }, 'tier-list': throughJson(tierList('ab')) },
    })!;
    expect(currentGraphic(doc).kind).toBe('blank');
    expect(rowsOf(doc.graphics['tier-list'] as ReturnType<typeof tierList>)[0]).toBe('ab');
  });

  it.each([null, undefined, 5, 'x', [], {}, { version: 4 }, { version: 3 }, { version: 2 }])(
    'refuses %j',
    (value) => expect(parseSaved(value)).toBeNull()
  );

  it('refuses a board type it doesn’t know', () => {
    expect(parseSaved({ ...newDoc(), kind: 'chart' })).toBeNull();
    expect(parseGraphic({ kind: 'chart' })).toBeNull();
  });
});

describe('untrusted boards', () => {
  const url = 'url(https://example.com/x)';

  it('keeps only #rrggbb colors', () => {
    const list = tierList('a');
    const colored = parseGraphic({
      ...list,
      background: url,
      border: 'red',
      tiers: [{ ...list.tiers[0], color: url }],
      tray: { ...list.tray, color: url },
    });
    expect(colored).toMatchObject({
      background: list.background,
      border: list.border,
      tiers: [{ color: expect.stringMatching(/^#[0-9a-f]{6}$/) }],
      tray: list.tray,
    });
    const canvas = canvasWith();
    expect(parseGraphic({ ...canvas, background: url, penColor: url })).toEqual(canvas);
  });

  it('drops cards and strokes that aren’t whole, and anything it doesn’t know', () => {
    const list = tierList('a');
    const items = [null, 'x', { name: 'No image' }, { ...card('b'), split: { name: 'x' } }];
    const read = parseGraphic({
      ...list,
      extra: 1,
      tiers: [{ ...list.tiers[0], extra: 1, items: [...items, { ...card('ok'), extra: 1 }] }],
    }) as typeof list;
    expect(read.tiers[0].items).toEqual([card('ok')]);
    expect(JSON.stringify(read)).not.toContain('extra');

    const stroke = { id: 's', tool: 'pen', color: '#000000', width: 4 };
    const canvas = parseGraphic({
      ...canvasWith(['ok', 1, 2]),
      items: [
        { ...card('ok'), x: 1, y: 2 },
        { ...card('no'), x: 1 },
        { ...card('no'), x: '1', y: 2 },
      ],
      strokes: [
        { ...stroke, points: [1, 2, 3] },
        { ...stroke, points: [1, '2'] },
        { ...stroke, tool: 'spray', points: [1, 2] },
        { ...stroke, width: 1e9, points: [1, 2] },
      ],
    });
    expect(canvas).toMatchObject({
      items: [{ id: 'ok', x: 1, y: 2 }],
      strokes: [{ width: 200, points: [1, 2] }],
    });
  });

  it('caps tiers and tray cards', () => {
    const list = tierList();
    expect(parseGraphic({ ...list, tiers: Array(9).fill(list.tiers[0]) })).toBeNull();
    expect(parseGraphic({ ...list, tiers: [] })).toBeNull();
    const read = parseGraphic({ ...list, tray: { ...list.tray, items: cards(500) } });
    expect(read!.tray.items).toHaveLength(MAX_TRAY_CARDS);
  });

  it('loads card images only over https from the hosts it knows', () => {
    expect(isImageHost(card('1').image)).toBe(true);
    for (const bad of [
      'http://assets.tcgdex.net/x.webp',
      'https://assets.tcgdex.net.example.com/x.webp',
      'https://example.com/assets.tcgdex.net',
      'javascript:alert(1)',
      '',
    ])
      expect(isImageHost(bad)).toBe(false);
  });
});
