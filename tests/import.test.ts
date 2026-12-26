import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultPrint, resolveCard, type CardResult } from '../src/app/cards';
import { importCards } from '../src/app/graphics/tier-list/model';
import { typeOf } from '../src/app/graphics';
import { parseImport } from '../src/app/importText';
import { canvasWith, card, cards, rowsOf, tierList } from './boards';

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

  it('reads a number with its set’s size, as printed', () => {
    expect(parseImport('Dragapult ex TWM 130/167').tray).toEqual([
      { name: 'Dragapult ex', set: 'TWM', number: '130', sure: false, line: 1 },
    ]);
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

  it('adds to a tier the group names, wherever it is, and renames only the others', () => {
    const groups = [
      { name: ' a', items: cards(1, 'x') },
      { name: 'New', items: cards(1, 'y') },
      { name: 'b', items: cards(1, 'z') },
    ];
    const { graphic } = importCards(tierList('a', 'b'), groups);
    expect(rowsOf(graphic)).toEqual(['ay0', 'bx0', 'z0', '']);
    expect(graphic.tiers.map((t) => t.name)).toEqual(['New', 'A', 'B', 'C']);
  });

  it.each([
    // In the order given, though some are named like a new list's own tiers
    ['S+ S A B', 'S+ S A B', '0 1 2 3'],
    ['A B C D', 'A B C D', '0 1 2 3'],
    ['S+ S A B C', 'S+ S A B C', '0 1 2 3 4'],
    ['S+ A', 'S+ A B C', '0 1 - -'],
    // To the tiers they name, where that order would leave two tiers with one name
    ['B', 'S A B C', '- - 0 -'],
    ['A B', 'S A B C', '- 0 1 -'],
    ['S+ B', 'S+ A B C', '0 - 1 -'],
    ['s a b c d', 'S A B C d', '0 1 2 3 4'],
  ])('puts %s into a new list as %s', (from, names, rows) => {
    const groups = from.split(' ').map((name, i) => ({ name, items: [card(`${i}`)] }));
    const { graphic } = importCards(tierList(), groups);
    expect(graphic.tiers.map((t) => t.name).join(' ')).toBe(names);
    expect(
      rowsOf(graphic)
        .map((r) => r || '-')
        .join(' ')
    ).toBe(rows);
  });

  it('keeps a named tier’s name when other groups add tiers', () => {
    // An old board's default names, which adding a tier turns into letters
    const list = tierList();
    ['Goated', 'Solid', 'Mid', 'Fraud'].forEach((name, i) => (list.tiers[i].name = name));
    const groups = [{ name: 'goated', items: [] }, ...Array(4).fill({ items: [] })];
    const { graphic } = importCards(list, groups);
    expect(graphic.tiers).toHaveLength(5);
    expect(graphic.tiers[0].name).toBe('Goated');
  });

  it('matches a tier name that has a line break', () => {
    const list = tierList();
    list.tiers[2].name = 'Top\nTier';
    const { graphic } = importCards(list, [{ name: 'Top Tier', items: cards(1, 'x') }]);
    expect(rowsOf(graphic)).toEqual(['', '', 'x0', '']);
    expect(graphic.tiers.map((t) => t.name)).toEqual(['S', 'A', 'Top\nTier', 'C']);
  });

  it('says when there are more groups than tiers can be', () => {
    const { graphic, errors } = importCards(tierList(), Array(9).fill({ items: [] }));
    expect(graphic.tiers).toHaveLength(8);
    expect(errors).toHaveLength(1);
  });
});

describe('a card imported by name alone', () => {
  const print = (name: string, set: string, number: string): CardResult => ({
    name,
    set,
    number,
    image: '',
    thumb: '',
  });
  // Newest first, as search gives them
  const results = [
    print('Mega Charizard Y ex', 'ASC', '22'),
    print('Charizard ex', 'OBF', '125'),
    print('Charizard', 'BRS', '18'),
    print('Charizard', 'BRS', '17'),
    print('Charizard', 'BS', '4'),
  ];

  it('is the newest print with exactly that name', () => {
    expect(defaultPrint(results, 'charizard ')).toMatchObject({ set: 'BRS', number: '17' });
    expect(defaultPrint(results, 'Charizard ex')).toMatchObject({ set: 'OBF' });
  });

  it('is the newest print containing it when none has exactly that name', () => {
    expect(defaultPrint(results, 'Chariz')).toMatchObject({ set: 'ASC' });
    expect(defaultPrint([], 'Charizard')).toBeUndefined();
  });
});

describe('a card imported by set and number', () => {
  afterEach(() => vi.unstubAllGlobals());

  const cards: Record<string, string> = {
    'EX 6': 'Charizard',
    'EX 12': 'Feraligatr',
    'EX 54': 'Meganium',
    'TWM 130': 'Dragapult ex',
    'SVE 1': 'Grass Energy',
    'M7 30': 'Mega Absol Z ex',
  };
  // Name searches find the plain Pokémon, as TCGdex does for a shortened name
  const imported = async (line: string) => {
    vi.stubGlobal('fetch', async (url: string) => {
      const { pathname, searchParams: q } = new URL(url, 'https://example.com');
      const found = (name: string, set: string, number: string) => ({ name, set, number });
      if (pathname === '/api/search') {
        const query = q.get('q')!;
        const plain = ['Umbreon', 'Charizard', 'Mewtwo', 'Dragapult ex'].includes(query);
        return Response.json({ results: plain ? [found(query, 'PRE', '1')] : [] });
      }
      const [set, number] = [q.get('set')!, q.get('number')!];
      const name = cards[`${set} ${number}`];
      return name ? Response.json(found(name, set, number)) : new Response(null, { status: 404 });
    });
    const card = await resolveCard(parseImport(line).tray[0]);
    return card && `${card.name} ${card.set} ${card.number}`;
  };

  it.each([
    'Umbreon VMAX 215/203',
    'Charizard GX 9/68',
    'Mewtwo VSTAR 86/78',
    'Charizard EX 12/106',
    'Mewtwo EX 54/99',
    'Charizard EX 12',
    'Charizard EX 200',
  ])('doesn’t import another card for %s', async (line) => {
    expect(await imported(line)).toBeNull();
  });

  it.each([
    ['Dragapult ex TWM 130/167', 'Dragapult ex TWM 130'],
    ['Charizard EX 6/165', 'Charizard EX 6'],
    ['Mega Absol Z ex M7 30/080', 'Mega Absol Z ex M7 30'],
    // A deck list's name for a card may not be TCGdex's
    ['Basic Grass Energy SVE 1', 'Grass Energy SVE 1'],
    ['Dragapult ex TWM 999', 'Dragapult ex PRE 1'],
  ])('imports %s', async (line, card) => {
    expect(await imported(line)).toBe(card);
  });
});

it('imports every group onto a blank canvas', () => {
  const groups = [{ items: cards(2, 'x') }, { name: 'y', items: cards(1, 'y') }];
  const { graphic } = typeOf('blank').importCards(canvasWith(['a', 1, 1]), groups);
  expect(graphic).toMatchObject({ items: ['a', 'x0', 'x1', 'y0'].map((id) => ({ id })) });
});
