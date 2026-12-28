import { newId, parseCardItem, type CardItem } from '../../cards';
import {
  PETREL_50,
  PETREL_850,
  PETREL_900,
  PETREL_950,
  darkReadsBetter,
  parseColor,
} from '../../color';
import type { Direction } from '../../canvas/keyboard';
import {
  BOARD_HEIGHT,
  CARD_HEIGHT,
  CARD_WIDTH,
  DEFAULT_SHAPE,
  boardWidth,
  parseShape,
  type ShapeId,
} from '../../canvas/size';
import { defaultTray, importTrayCards, parseTray, type Tray } from '../../canvas/tray';
import type { ResolvedGroup } from '../../importText';
import type { CardPlacement, Placed, Point } from '../types';

export type Slot = {
  id: string;
  name: string;
  item: CardItem | null;
};

export type Grid = {
  kind: 'grid';
  // What Reset Board Styles goes back to, and what an added slot is named for
  template: GridTemplateId;
  shape: ShapeId;
  background: string;
  border: string;
  // Hidden or blank leaves its room to the cards
  title: string;
  showTitle: boolean;
  showLabels: boolean;
  // Null until one is picked: dark or light, whichever reads better on the background
  titleColor: string | null;
  labelColor: string | null;
  // 0 fits them to the board (gridLayout)
  columns: number;
  // In reading order
  slots: Slot[];
  tray: Tray;
};

export const MIN_SLOTS = 1;
export const MAX_SLOTS = 24;
export const MAX_COLUMNS = 12;
export const AUTO_COLUMNS = 0;

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
// Storm 800, as the tier list's (design/theme.css)
const DEFAULT_BACKGROUND = '#2a4352';
const DEFAULT_BORDER = PETREL_900;
const DEFAULT_TRAY_COLOR = PETREL_850;

// Where a grid starts: its words, how many slots and the shape they suit. Picking one keeps
// the board's colors and cards.
export type GridTemplate = {
  id: string;
  label: string;
  title: string;
  slots: number;
  showLabels: boolean;
  shape: ShapeId;
  // Also an added slot's, unless another slot has it
  slotName: (index: number) => string;
};

// In the Template dropdown's order, the first a new grid's
export const GRID_TEMPLATES = [
  {
    id: 'year-in-decks',
    label: 'Year in Decks',
    title: 'My Year in Decks',
    slots: MONTHS.length,
    showLabels: true,
    shape: DEFAULT_SHAPE,
    slotName: (index: number) => MONTHS[index] ?? String(index + 1),
  },
  {
    // Posted as a square of three by three, the cards unlabeled
    id: 'cards-that-made-me',
    label: '9 Cards That Made Me',
    title: '9 Cards That Made Me',
    slots: 9,
    showLabels: false,
    shape: '1:1',
    slotName: (index: number) => String(index + 1),
  },
] as const satisfies readonly GridTemplate[];

export type GridTemplateId = (typeof GRID_TEMPLATES)[number]['id'];
const DEFAULT_TEMPLATE: GridTemplateId = GRID_TEMPLATES[0].id;

export const templateOf = (id: GridTemplateId): GridTemplate =>
  GRID_TEMPLATES.find((t) => t.id === id) ?? GRID_TEMPLATES[0];

export function defaultGrid(id: GridTemplateId = DEFAULT_TEMPLATE): Grid {
  const template = templateOf(id);
  return {
    kind: 'grid',
    template: id,
    shape: template.shape,
    background: DEFAULT_BACKGROUND,
    border: DEFAULT_BORDER,
    title: template.title,
    showTitle: true,
    showLabels: template.showLabels,
    titleColor: null,
    labelColor: null,
    columns: AUTO_COLUMNS,
    slots: Array.from({ length: template.slots }, (_, i) => ({
      id: newId(),
      name: template.slotName(i),
      item: null,
    })),
    tray: defaultTray(DEFAULT_TRAY_COLOR),
  };
}

// Inter's capitals, a share of the font's size. Text is spaced by them rather than by its
// line, so the gaps look as even as they measure.
export const CAP_HEIGHT = 0.727;
// Design pixels
export const TITLE_SIZE = 36;
const TITLE_HEIGHT = TITLE_SIZE * CAP_HEIGHT;
const MIN_GAP = 10;
// Shares of the card's width, so any number of slots fits any shape
const GAP = 0.14;
// Past it the gaps would pull the grid apart, so the rest goes around it
const MAX_GAP = 0.75;
const LABEL_SIZE = 0.125;
const LABEL_HEIGHT = LABEL_SIZE * CAP_HEIGHT + 0.06;
// How much larger the labels may get, taking up room left down the board
const MAX_LABEL_GROWTH = 1.2;
// How much smaller the cards may get to make the gaps across and down the same
const EVEN_SHRINK = 0.9;
const CARD_RATIO = CARD_HEIGHT / CARD_WIDTH;

export const shownTitle = (grid: Grid) => (grid.showTitle ? grid.title.trim() : '');

// What a color not yet picked is drawn in
export const inkOn = (background: string) =>
  darkReadsBetter(background, PETREL_950) ? PETREL_950 : PETREL_50;

export type SlotBox = {
  x: number;
  y: number;
  width: number;
  height: number;
  labelHeight: number;
  labelSize: number;
};

// `x`, `y` are the card's corner; its label is the `labelHeight` above it. Left to choose
// its columns, it takes the number that makes the cards largest. One gap across, from edge
// to edge, and one down: over the title, under it, between the rows and under the last.
export function gridLayout(grid: Grid) {
  const count = grid.slots.length;
  const boardW = boardWidth(grid.shape);
  const titleHeight = shownTitle(grid) ? TITLE_HEIGHT : 0;
  const boardH = BOARD_HEIGHT - titleHeight;
  const rowRatio = CARD_RATIO + (grid.showLabels ? LABEL_HEIGHT : 0);
  const gapsDown = (rows: number) => rows + (titleHeight ? 2 : 1);
  const widthFor = (columns: number) => {
    const rows = Math.ceil(count / columns);
    const across = columns + 1;
    const down = gapsDown(rows);
    return Math.min(
      boardW / (columns + across * GAP),
      (boardW - across * MIN_GAP) / columns,
      boardH / (rows * rowRatio + down * GAP),
      (boardH - down * MIN_GAP) / (rows * rowRatio)
    );
  };
  let columns = Math.min(grid.columns, count);
  if (grid.columns === AUTO_COLUMNS) {
    columns = 1;
    for (let c = 2; c <= count; c++) if (widthFor(c) > widthFor(columns)) columns = c;
  }
  const rows = Math.ceil(count / columns);
  const across = columns + 1;
  const down = gapsDown(rows);
  const largest = widthFor(columns);
  // Where both gaps come out the same
  const even = (boardW / across - boardH / down) / (columns / across - (rows * rowRatio) / down);
  const width = even >= largest * EVEN_SHRINK && even <= largest ? even : largest;
  const height = width * CARD_RATIO;
  const gapX = Math.min((boardW - columns * width) / across, width * MAX_GAP);
  // Larger labels take what the gaps down have over the gap across
  const label = grid.showLabels ? width * LABEL_HEIGHT : 0;
  const spare = (boardH - rows * (height + label) - down * gapX) / rows;
  const labelHeight = Math.max(label, Math.min(label + spare, label * MAX_LABEL_GROWTH));
  const rowHeight = height + labelHeight;
  const gapY = Math.min((boardH - rows * rowHeight) / down, width * MAX_GAP);
  const left = (boardW - columns * width - (columns - 1) * gapX) / 2;
  const titleY = (boardH - rows * rowHeight - (down - 2) * gapY) / 2;
  const top = titleY + (titleHeight ? titleHeight + gapY : 0);
  const boxes: SlotBox[] = grid.slots.map((_, i) => ({
    x: left + (i % columns) * (width + gapX),
    y: top + Math.floor(i / columns) * (rowHeight + gapY) + labelHeight,
    width,
    height,
    labelHeight,
    labelSize: (labelHeight * LABEL_SIZE) / LABEL_HEIGHT,
  }));
  return { columns, rows, width, boxes, title: { y: titleY, height: titleHeight } };
}

export function layoutCards(grid: Grid): CardPlacement[] {
  const { boxes } = gridLayout(grid);
  return grid.slots.flatMap(({ item }, targetIndex) => {
    const { x, y, width, height } = boxes[targetIndex];
    return item ? [{ item, targetIndex, x, y, width, height }] : [];
  });
}

// The slot under the point, label included, or -1
export function slotAt(grid: Grid, { x, y }: Point) {
  return gridLayout(grid).boxes.findIndex(
    (b) => x >= b.x && x < b.x + b.width && y >= b.y - b.labelHeight && y < b.y + b.height
  );
}

// By center, for a card dropped in a gap or past the edge
export function nearestSlot(grid: Grid, { x, y }: Point) {
  const distances = gridLayout(grid).boxes.map((b) =>
    Math.hypot(b.x + b.width / 2 - x, b.y + b.height / 2 - y)
  );
  return distances.indexOf(Math.min(...distances));
}

const setItem = (grid: Grid, index: number, item: CardItem | null): Grid => ({
  ...grid,
  slots: grid.slots.map((s, i) => (i === index ? { ...s, item } : s)),
});

// The slot itself, or the next one after it, starting over past the last. -1 when full.
export function emptySlotFrom(grid: Grid, index: number) {
  const count = grid.slots.length;
  for (let n = 0; n < count; n++) {
    const at = (index + n) % count;
    if (!grid.slots[at].item) return at;
  }
  return -1;
}

export function addCard(grid: Grid, item: CardItem, index: number): Placed<Grid> {
  const at = emptySlotFrom(grid, index);
  return at < 0 ? { error: 'Every Slot Is Full' } : setItem(grid, at, item);
}

const slotOf = (grid: Grid, id: string) => grid.slots.findIndex((s) => s.item?.id === id);

// Swaps with the card already there. The grid as it was when it doesn't move: a new one
// would be a step to undo.
export function moveCard(grid: Grid, id: string, to: number): Grid {
  const from = slotOf(grid, id);
  if (from < 0 || from === to || !grid.slots[to]) return grid;
  const { item } = grid.slots[from];
  return setItem(setItem(grid, from, grid.slots[to].item), to, item);
}

// Null past the last row, where the editor's card tray is
export function nudgeCard(grid: Grid, id: string, direction: Direction): Grid | null {
  const from = slotOf(grid, id);
  if (from < 0) return grid;
  if (direction === 'left' || direction === 'right') {
    return moveCard(grid, id, from + (direction === 'right' ? 1 : -1));
  }
  const { columns, rows } = gridLayout(grid);
  if (direction === 'up') return moveCard(grid, id, from - columns);
  if (Math.floor(from / columns) === rows - 1) return null;
  // The last row can be short
  return moveCard(grid, id, Math.min(from + columns, grid.slots.length - 1));
}

// In the next empty slot, or with none, the card tray
export function addBeside(grid: Grid, id: string, item: CardItem): Placed<Grid> {
  const at = slotOf(grid, id);
  if (at < 0) return grid;
  const empty = emptySlotFrom(grid, at);
  if (empty >= 0) return setItem(grid, empty, item);
  const { tray, errors } = importTrayCards(grid.tray, [item]);
  return errors.length ? { error: 'Every Slot and the Card Tray Are Full' } : { ...grid, tray };
}

// Named for its place, unless another slot has that name
export function addSlot(grid: Grid): Grid | null {
  const count = grid.slots.length;
  if (count >= MAX_SLOTS) return null;
  const names = new Set(grid.slots.map((s) => plainName(s.name)));
  let name = templateOf(grid.template).slotName(count);
  for (let n = count + 1; names.has(plainName(name)); n++) name = String(n);
  return { ...grid, slots: [...grid.slots, { id: newId(), name, item: null }] };
}

// Its card goes to the end of the card tray, if it fits. Null when it's the only slot.
export function removeSlot(grid: Grid, index: number) {
  const slot = grid.slots[index];
  if (!slot || grid.slots.length <= MIN_SLOTS) return null;
  const cards = slot.item ? [slot.item] : [];
  const { tray } = importTrayCards(grid.tray, cards);
  const moved = tray.items.length - grid.tray.items.length;
  return {
    grid: { ...grid, slots: grid.slots.filter((_, i) => i !== index), tray },
    moved,
    left: cards.length - moved,
  };
}

export function restyle(grid: Grid): Grid {
  const template = templateOf(grid.template);
  const fresh = defaultGrid(grid.template);
  return {
    ...grid,
    background: fresh.background,
    border: fresh.border,
    title: fresh.title,
    showTitle: fresh.showTitle,
    showLabels: fresh.showLabels,
    titleColor: fresh.titleColor,
    labelColor: fresh.labelColor,
    columns: fresh.columns,
    // However many slots it has: they hold its cards, which it keeps
    slots: grid.slots.map((s, i) => ({ ...s, name: template.slotName(i) })),
    tray: { ...grid.tray, color: fresh.tray.color },
  };
}

// The template's words, slots and shape, the board's colors kept. Cards in the slots that go
// fill the empty ones left, in order, then go to the end of the card tray, if they fit.
export function applyTemplate(grid: Grid, id: GridTemplateId) {
  const template = templateOf(id);
  const kept = grid.slots.slice(0, template.slots);
  const extra = Array.from({ length: template.slots - kept.length }, () => ({
    id: newId(),
    name: '',
    item: null,
  }));
  let next: Grid = {
    ...grid,
    template: id,
    shape: template.shape,
    title: template.title,
    showTitle: true,
    showLabels: template.showLabels,
    columns: AUTO_COLUMNS,
    slots: [...kept, ...extra].map((s, i) => ({ ...s, name: template.slotName(i) })),
  };
  const cut = grid.slots.slice(template.slots).flatMap((s) => (s.item ? [s.item] : []));
  const toTray: CardItem[] = [];
  for (const item of cut) {
    const placed = addCard(next, item, 0);
    if ('error' in placed) toTray.push(item);
    else next = placed;
  }
  const { tray } = importTrayCards(next.tray, toTray);
  const moved = tray.items.length - next.tray.items.length;
  return { grid: { ...next, tray }, moved, left: toTray.length - moved };
}

// Names and the title are drawn on one line; import and links can hold line breaks
const oneLine = (text: string) => text.replace(/\s*\n\s*/g, ' ');

const plainName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

// A group named as a slot is starts there. The others start at the empty slots no group is
// named for, in order, naming each if they have a name. A slot holds one card, so the rest
// of a group's cards then fill the slots still empty.
export function importCards(grid: Grid, groups: ResolvedGroup[]) {
  const named = groups.map(({ name }) =>
    name === undefined || !name.trim()
      ? -1
      : grid.slots.findIndex((s) => plainName(s.name) === plainName(name))
  );
  const free = grid.slots.flatMap((s, i) => (s.item || named.includes(i) ? [] : [i]));
  const rest: { item: CardItem; from: number }[] = [];
  let next = grid;
  let left = 0;
  groups.forEach(({ name, items }, n) => {
    // Unnamed cards only fill what's empty, leaving the named groups' slots be
    const at = named[n] >= 0 ? named[n] : name?.trim() ? (free.shift() ?? -1) : -1;
    if (at >= 0 && named[n] < 0) {
      next = {
        ...next,
        slots: next.slots.map((s, i) => (i === at ? { ...s, name: oneLine(name!) } : s)),
      };
    }
    const [first, ...others] = items;
    const starts = first && at >= 0 && !next.slots[at].item;
    if (starts) next = setItem(next, at, first);
    rest.push(...(starts ? others : items).map((item) => ({ item, from: Math.max(at, 0) })));
  });
  for (const { item, from } of rest) {
    const placed = addCard(next, item, from);
    if ('error' in placed) left++;
    else next = placed;
  }
  const errors = left
    ? [`${left} ${left === 1 ? 'Card' : 'Cards'} Didn't Fit: Every Slot Is Full`]
    : [];
  return { graphic: next, errors };
}

export function parseGrid(value: unknown): Grid | null {
  const grid = value as Grid | null;
  if (
    grid?.kind !== 'grid' ||
    !Array.isArray(grid.slots) ||
    grid.slots.length < MIN_SLOTS ||
    grid.slots.length > MAX_SLOTS ||
    !grid.slots.every((s) => typeof s?.name === 'string')
  ) {
    return null;
  }
  const { columns } = grid;
  const template = GRID_TEMPLATES.find((t) => t.id === grid.template)?.id ?? DEFAULT_TEMPLATE;
  // A shared board comes from anywhere, so only what a grid holds is kept, each card checked
  return {
    kind: 'grid',
    // Grids saved before templates are a year
    template,
    shape: parseShape(grid.shape),
    background: parseColor(grid.background, DEFAULT_BACKGROUND),
    border: parseColor(grid.border, DEFAULT_BORDER),
    title: typeof grid.title === 'string' ? oneLine(grid.title) : templateOf(template).title,
    showTitle: grid.showTitle !== false,
    showLabels: grid.showLabels !== false,
    titleColor: parseColor(grid.titleColor, '') || null,
    labelColor: parseColor(grid.labelColor, '') || null,
    columns:
      Number.isInteger(columns) && columns >= 1 && columns <= MAX_COLUMNS ? columns : AUTO_COLUMNS,
    slots: grid.slots.map((s) => ({
      id: typeof s.id === 'string' && s.id ? s.id : newId(),
      name: oneLine(s.name),
      item: parseCardItem(s.item),
    })),
    tray: parseTray(grid.tray, DEFAULT_TRAY_COLOR),
  };
}
