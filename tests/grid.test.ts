import { describe, expect, it } from 'vitest';
import { besideInPlace, keyPlaces } from '../src/app/boardText';
import { BOARD_HEIGHT, SHAPES, boardWidth } from '../src/app/canvas/size';
import { MAX_TRAY_CARDS } from '../src/app/canvas/tray';
import { parseGraphic } from '../src/app/document';
import { typeOf } from '../src/app/graphics';
import {
  MAX_COLUMNS,
  MAX_SLOTS,
  addCard,
  addSlot,
  applyTemplate,
  defaultGrid,
  gridLayout,
  importCards,
  moveCard,
  nudgeCard,
  removeSlot,
  restyle,
  type Grid,
} from '../src/app/graphics/grid/model';
import { cardsAndInk } from '../src/app/history';
import { duplicateCard, separateCard } from '../src/app/splits';
import { card, cards, gridOf, slotsOf, throughJson } from './boards';

const names = (grid: Grid) => grid.slots.map((s) => s.name);

describe('grid layout', () => {
  it('fits a year to the board’s shape', () => {
    expect(gridLayout(gridOf())).toMatchObject({ columns: 6, rows: 2 });
    expect(gridLayout({ ...gridOf(), shape: '4:5' })).toMatchObject({ columns: 4, rows: 3 });
  });

  // Each gap down the board, to the title's and labels' capitals, and across it
  const gaps = (grid: Grid) => {
    const { boxes, columns, title } = gridLayout(grid);
    const between = (edges: [number, number][], end: number) =>
      [...edges, [end, end]].map(([start], i) => start - (i ? edges[i - 1][1] : 0));
    const rows = boxes.filter((_, i) => i % columns === 0);
    return {
      down: between(
        [
          ...(title.height ? [[title.y, title.y + title.height] as [number, number]] : []),
          ...rows.map((b): [number, number] => [b.y - b.labelHeight, b.y + b.height]),
        ],
        BOARD_HEIGHT
      ),
      across: between(
        boxes.slice(0, columns).map((b): [number, number] => [b.x, b.x + b.width]),
        boardWidth(grid.shape)
      ),
    };
  };

  it('spaces a year evenly, with and without its title and labels', () => {
    for (const { id: shape } of SHAPES)
      for (const showTitle of [true, false])
        for (const showLabels of [true, false]) {
          const { down, across } = gaps({ ...gridOf(), shape, showTitle, showLabels });
          for (const gap of down) expect(gap).toBeCloseTo(down[0], 5);
          for (const gap of across) expect(gap).toBeCloseTo(across[0], 5);
          expect(Math.min(...down, ...across)).toBeGreaterThanOrEqual(10 - 1e-6);
        }
  });

  it('gives a hidden title’s room to the cards', () => {
    const shown = gridLayout(gridOf());
    const hidden = gridLayout({ ...gridOf(), showTitle: false });
    expect(hidden.boxes[0].y).toBeLessThan(shown.boxes[0].y);
    expect(hidden).toEqual(gridLayout({ ...gridOf(), title: ' ' }));
  });

  it('keeps every slot on the board, whatever the shape, count and columns', () => {
    let full = gridOf();
    while (full.slots.length < MAX_SLOTS) full = addSlot(full)!;
    for (const { id: shape } of SHAPES)
      for (let count = 1; count <= MAX_SLOTS; count++)
        for (let columns = 0; columns <= MAX_COLUMNS; columns++) {
          const { boxes } = gridLayout({
            ...full,
            shape,
            columns,
            slots: full.slots.slice(0, count),
          });
          for (const b of boxes) {
            expect(b.width).toBeGreaterThan(0);
            expect(b.x).toBeGreaterThanOrEqual(0);
            expect(b.y - b.labelHeight).toBeGreaterThanOrEqual(0);
            expect(b.x + b.width).toBeLessThanOrEqual(boardWidth(shape));
            expect(b.y + b.height).toBeLessThanOrEqual(BOARD_HEIGHT);
          }
        }
  });
});

describe('cards on a grid', () => {
  it('adds to the slot, or the next empty one, starting over', () => {
    expect(slotsOf(addCard(gridOf('ab', 4), card('x'), 0) as Grid)).toBe('abx ');
    expect(slotsOf(addCard(gridOf(' b d', 4), card('x'), 3) as Grid)).toBe('xb d');
    expect(addCard(gridOf('abcd', 4), card('x'), 0)).toHaveProperty('error');
  });

  it('swaps a card with the one in its new slot', () => {
    expect(slotsOf(moveCard(gridOf('ab ', 3), 'a', 1))).toBe('ba ');
    expect(slotsOf(moveCard(gridOf('ab ', 3), 'a', 2))).toBe(' ba');
    const grid = gridOf('ab', 3);
    expect(moveCard(grid, 'a', 0)).toBe(grid);
    expect(moveCard(grid, 'z', 1)).toBe(grid);
  });

  it('nudges a card a slot, or a row, and into the tray past the last', () => {
    const grid = { ...gridOf('abcde', 5), columns: 3 };
    expect(slotsOf(nudgeCard(grid, 'a', 'right')!)).toBe('bacde');
    expect(slotsOf(nudgeCard(grid, 'a', 'down')!)).toBe('dbcae');
    expect(slotsOf(nudgeCard(grid, 'c', 'down')!)).toBe('abedc');
    expect(nudgeCard(grid, 'a', 'left')).toBe(grid);
    expect(nudgeCard(grid, 'a', 'up')).toBe(grid);
    expect(nudgeCard(grid, 'e', 'right')).toBe(grid);
    expect(nudgeCard(grid, 'd', 'down')).toBeNull();
  });

  it('drops a card in the slot nearest the point', () => {
    const grid = gridOf('', 4);
    const { boxes } = gridLayout(grid);
    const dropped = typeOf('grid').dropCard(grid, card('x'), {
      x: boxes[2].x + 5,
      y: boxes[2].y + 5,
    });
    expect(slotsOf(dropped as Grid)).toBe('  x ');
  });

  it('is one place for the arrow keys, with the tray another', () => {
    const grid = gridOf('a b');
    grid.tray = { ...grid.tray, enabled: true, items: [card('t')] };
    expect(keyPlaces(grid).map((p) => p.items.map((i) => i.id).join(''))).toEqual(['ab', 't']);
  });

  it('goes along the row with the arrows, then on to the next', () => {
    const grid = gridOf('a    b c');
    const beside = (id: string, direction: 'left' | 'right') =>
      besideInPlace(grid, id, direction, ['a', 'b', 'c']);
    expect(beside('a', 'right')).toBe('b');
    expect(beside('b', 'right')).toBe('c');
    expect(beside('c', 'left')).toBe('b');
    expect(beside('c', 'right')).toBeNull();
    expect(besideInPlace(grid, 'a', 'right', ['a', 'c'])).toBe('c');
  });

  it('never loses a split card’s bottom half', () => {
    const { name, image } = card('z');
    const split = (ids: string, tray: number) => {
      const grid = gridOf(ids, 3);
      grid.slots[0].item!.split = { name, image };
      grid.tray = { ...grid.tray, items: cards(tray) };
      return { grid, apart: separateCard(grid, 'a') };
    };
    expect((split('ab', 0).apart as Grid).slots[2].item).toMatchObject({ name, image });
    const toTray = split('abc', 1).apart as Grid;
    expect(toTray.tray).toMatchObject({ enabled: true, items: [{}, { name }] });
    const full = split('abc', MAX_TRAY_CARDS);
    expect(full.apart).toHaveProperty('error');
    expect(full.grid.slots[0].item!.split).toMatchObject({ name, image });
  });

  it('duplicates a card into the next empty slot, then the card tray', () => {
    const grid = gridOf('ab', 3);
    grid.slots[0].item!.split = { name: 'Card z', image: card('z').image };
    const copied = duplicateCard(grid, 'a') as Grid;
    expect(copied.slots[2].item).toMatchObject({ name: 'Card a', split: { name: 'Card z' } });
    expect(copied.slots[2].item!.id).not.toBe('a');
    const toTray = duplicateCard(copied, 'b') as Grid;
    expect(toTray.tray).toMatchObject({ enabled: true, items: [{ name: 'Card b' }] });
    const full = { ...copied, tray: { ...copied.tray, items: cards(MAX_TRAY_CARDS) } };
    expect(duplicateCard(full, 'a')).toHaveProperty('error');
  });
});

describe('slots', () => {
  it('adds up to the most, never repeating a name', () => {
    let grid = gridOf();
    grid.slots[0].name = '13';
    grid = addSlot(grid)!;
    expect(names(grid).at(-1)).toBe('14');
    while (grid.slots.length < MAX_SLOTS) grid = addSlot(grid)!;
    expect(new Set(names(grid)).size).toBe(MAX_SLOTS);
    expect(addSlot(grid)).toBeNull();
  });

  it('sends a removed slot’s card to the tray', () => {
    const removed = removeSlot(gridOf('ab', 2), 0)!;
    expect(removed).toMatchObject({ moved: 1, left: 0 });
    expect(slotsOf(removed.grid)).toBe('b');
    expect(removed.grid.tray).toMatchObject({ enabled: true, items: [{ id: 'a' }] });
    expect(removeSlot(removed.grid, 0)).toBeNull();
  });

  it('counts adding an empty one as a step to undo', () => {
    const grid = { ...gridOf('a'), columns: 12 };
    expect(cardsAndInk(addSlot(grid)!)).not.toBe(cardsAndInk(grid));
  });
});

describe('grid templates', () => {
  it('starts 9 Cards That Made Me as a square of three by three, unlabeled', () => {
    const grid = defaultGrid('cards-that-made-me');
    expect(grid).toMatchObject({ title: '9 Cards That Made Me', shape: '1:1', showLabels: false });
    expect(names(grid)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
    expect(gridLayout(grid)).toMatchObject({ columns: 3, rows: 3 });
  });

  it('keeps the cards and colors, filling empty slots before the card tray', () => {
    const year = { ...gridOf('ab        yz'), background: '#123456', columns: 4 };
    const { grid, moved, left } = applyTemplate(year, 'cards-that-made-me');
    expect(slotsOf(grid)).toBe('abyz     ');
    expect(grid).toMatchObject({
      background: '#123456',
      columns: 0,
      template: 'cards-that-made-me',
    });
    expect([moved, left]).toEqual([0, 0]);
    const full = applyTemplate(gridOf('abcdefghijkl'), 'cards-that-made-me');
    expect(slotsOf(full.grid)).toBe('abcdefghi');
    expect(full.grid.tray.items.map((c) => c.id)).toEqual(['j', 'k', 'l']);
    expect([full.moved, full.left]).toEqual([3, 0]);
  });

  it('says how many cards the card tray had no room for', () => {
    const grid = gridOf('abcdefghijkl');
    const tray = {
      ...grid.tray,
      items: Array.from({ length: MAX_TRAY_CARDS - 1 }, (_, i) => card(`t${i}`)),
    };
    const { moved, left } = applyTemplate({ ...grid, tray }, 'cards-that-made-me');
    expect([moved, left]).toEqual([1, 2]);
  });

  it('goes back to a year, its months and slots, keeping the cards in place', () => {
    const nine = applyTemplate(gridOf('abc'), 'cards-that-made-me').grid;
    const { grid } = applyTemplate(nine, 'year-in-decks');
    expect(names(grid)).toEqual(names(gridOf()));
    expect(slotsOf(grid)).toBe('abc         ');
    expect(grid).toMatchObject({ title: 'My Year in Decks', shape: '16:9', showLabels: true });
  });

  it('names added slots and Reset Board Styles from the template', () => {
    const nine = { ...defaultGrid('cards-that-made-me'), title: 'Mine', showLabels: true };
    expect(names(addSlot(nine)!).at(-1)).toBe('10');
    expect(restyle(nine)).toMatchObject({ title: '9 Cards That Made Me', showLabels: false });
  });

  it('reads a grid saved before templates as a year', () => {
    const grid = gridOf('a');
    const old: Partial<Grid> = { ...grid };
    delete old.template;
    expect(parseGraphic(throughJson(old))).toEqual(grid);
  });
});

describe('importing to a grid', () => {
  it('fills the empty slots in order', () => {
    const { graphic, errors } = importCards(gridOf(' b', 4), [{ items: [...'xy'].map(card) }]);
    expect(slotsOf(graphic)).toBe('xby ');
    expect(errors).toEqual([]);
  });

  it('puts a group in the slot it names, and names a slot for any other', () => {
    const { graphic } = importCards(gridOf('', 4), [
      { name: 'mar', items: [card('m'), card('n')] },
      { name: 'Week 1', items: [card('w')] },
      { name: 'Jan', items: [card('j')] },
    ]);
    expect(slotsOf(graphic)).toBe('jwmn');
    expect(names(graphic)).toEqual(['Jan', 'Week 1', 'Mar', 'Apr']);
  });

  it('keeps names on one line', () => {
    const { graphic } = importCards(gridOf('', 1), [{ name: 'Week\n1', items: [] }]);
    expect(names(graphic)).toEqual(['Week 1']);
    expect(parseGraphic({ ...graphic, title: 'My\nDecks' })).toMatchObject({ title: 'My Decks' });
  });

  it('says how many didn’t fit, and keeps the cards already there', () => {
    const { graphic, errors } = importCards(gridOf('a', 2), [{ name: 'Jan', items: cards(3) }]);
    expect(slotsOf(graphic)).toBe('ac0');
    expect(errors).toEqual(["2 Cards Didn't Fit: Every Slot Is Full"]);
  });
});

describe('saved grids', () => {
  it('reads back one with cards', () => {
    const grid = {
      ...gridOf('a c'),
      title: 'Decks',
      columns: 4,
      showTitle: false,
      showLabels: false,
      titleColor: '#ff0000',
      labelColor: '#00ff00',
    };
    expect(parseGraphic(throughJson(grid))).toEqual(grid);
  });

  it('checks everything in a linked one', () => {
    const grid = gridOf('ab', 2);
    const read = parseGraphic({
      ...grid,
      background: 'url(https://example.com/x)',
      titleColor: 'url(https://example.com/x)',
      labelColor: 'red',
      columns: 1e9,
      title: 5,
      template: 'nope',
      extra: 1,
      slots: [
        { ...grid.slots[0], extra: 1 },
        { ...grid.slots[1], item: { name: 'No image' } },
      ],
    }) as Grid;
    expect(read).toEqual({ ...grid, slots: [grid.slots[0], { ...grid.slots[1], item: null }] });
    const slots = (count: number) => ({ ...grid, slots: Array(count).fill(grid.slots[0]) });
    expect(parseGraphic(slots(MAX_SLOTS + 1))).toBeNull();
    expect(parseGraphic(slots(0))).toBeNull();
    expect(parseGraphic({ ...grid, slots: [null] })).toBeNull();
    expect(parseGraphic({ ...grid, slots: [{ name: {} }] })).toBeNull();
  });
});
