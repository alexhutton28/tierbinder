import { parseCardItem, type CardItem } from '../cards';
import type { CardPlacement, Point } from '../graphics/types';
import { CARD_HEIGHT, CARD_WIDTH } from './size';
import { parseColor } from '../color';

export type Tray = {
  // Cards stay in it while it's off
  enabled: boolean;
  color: string;
  items: CardItem[];
};

export const MAX_TRAY_CARDS = 48;

// Design pixels, above a full-size card and below it: with them it's about as tall as a tier
const TRAY_PADDING = 15;
// A share of a card's width
const GAP_SHARE = 0.1;
// Design pixels: a 16:9 board's width. In the image, under a narrower board, the tray is
// the board's width instead.
export const TRAY_WIDTH = 1200;
// On-screen pixels, whatever the board's scale. In exports it sits flush under the board,
// square.
export const TRAY_GAP = 16;
export const TRAY_RADIUS = 8;
// On-screen pixels: text-body
export const TRAY_HINT_SIZE = 14;
export const TRAY_HINT = 'Send Cards to Card Tray to Hold Them';

export function defaultTray(color: string): Tray {
  return { enabled: false, color, items: [] };
}

// Boards saved before trays have none
export function parseTray(value: unknown, color: string): Tray {
  const tray = value as Tray | null | undefined;
  if (!tray || !Array.isArray(tray.items)) return defaultTray(color);
  return {
    enabled: tray.enabled === true,
    color: parseColor(tray.color, color),
    items: tray.items
      .map(parseCardItem)
      .filter((item) => item !== null)
      .slice(0, MAX_TRAY_CARDS),
  };
}

// In the image, how far cards shrink to stay in one row, as a share of full size, before a
// second row starts at that size
const MIN_ROW_SHARE = 0.75;
const MAX_ROWS = 2;
// On screen, how much of each card shows at least in one row, as a share of its width,
// before they're dealt into two
const MIN_SHOWN = 0.5;
// The cards' width in two rows, a share of full size
const TWO_ROW_SHARE = 0.75;

// The cards' width in design pixels, in a row that scrolls; false, they all fit the tray
export type OneRow = false | number;

type Rows = { columns: number; width: number; stepX: number; stepY: number };

const heightOf = (width: number) => (width * CARD_HEIGHT) / CARD_WIDTH;

// From one card to the next, so `columns` of them end at the row's end, or a gap apart where
// there's room
const stepFor = (columns: number, width: number, inner: number) =>
  Math.min(width * (1 + GAP_SHARE), (inner - width) / Math.max(1, columns - 1));

// The tray keeps one height whatever it holds, so the board above never moves as cards come
// and go. Cards stay full size in one row, overlapping past 10 (at TRAY_WIDTH) until half
// of each shows (22). Then they're dealt into two rows, the front one covering the lower part
// of the back one.
function screenRows(count: number, trayWidth: number, oneRow: OneRow): Rows {
  const all = Math.max(1, count);
  if (oneRow) return { columns: all, width: oneRow, stepX: oneRow * (1 + GAP_SHARE), stepY: 0 };
  const inner = trayWidth - 2 * TRAY_PADDING;
  const step = stepFor(all, CARD_WIDTH, inner);
  if (step >= CARD_WIDTH * MIN_SHOWN) {
    return { columns: all, width: CARD_WIDTH, stepX: step, stepY: 0 };
  }
  const columns = Math.ceil(all / 2);
  const width = CARD_WIDTH * TWO_ROW_SHARE;
  return {
    columns,
    width,
    stepX: stepFor(columns, width, inner),
    stepY: CARD_HEIGHT - heightOf(width),
  };
}

// Every card whole, since nothing in an image can be hovered. At TRAY_WIDTH: up to 10 cards
// at full size in one row, then shrinking to fit it down to MIN_ROW_SHARE (14 cards), then a
// second row at that size (up to 28), then both rows shrinking (48 are two rows of 24, about
// 45% of full size)
function imageRows(count: number, trayWidth: number): Rows {
  const inner = trayWidth - 2 * TRAY_PADDING;
  const widthFor = (columns: number) =>
    Math.min(CARD_WIDTH, inner / (columns + (columns - 1) * GAP_SHARE));
  const minWidth = CARD_WIDTH * MIN_ROW_SHARE;
  let columns = Math.max(1, count);
  let width = widthFor(columns);
  if (width < minWidth) {
    columns = Math.max(
      1,
      Math.floor((inner + minWidth * GAP_SHARE) / (minWidth * (1 + GAP_SHARE)))
    );
    width = minWidth;
    if (count > MAX_ROWS * columns) {
      columns = Math.ceil(count / MAX_ROWS);
      width = widthFor(columns);
    }
  }
  const gap = width * GAP_SHARE;
  return { columns, width, stepX: width + gap, stepY: heightOf(width) + gap };
}

const place = (tray: Tray, { columns, width, stepX, stepY }: Rows): CardPlacement[] =>
  tray.items.map((item, i) => ({
    item,
    x: TRAY_PADDING + (i % columns) * stepX,
    y: TRAY_PADDING + Math.floor(i / columns) * stepY,
    width,
    height: heightOf(width),
  }));

export function trayHeight(oneRow: OneRow = false) {
  return 2 * TRAY_PADDING + heightOf(oneRow || CARD_WIDTH);
}

export function imageTrayHeight(count: number, trayWidth: number) {
  const { columns, width, stepY } = imageRows(count, trayWidth);
  const rows = Math.max(1, Math.ceil(count / columns));
  // Whole pixels, as exports are
  return Math.round(2 * TRAY_PADDING + (rows - 1) * stepY + heightOf(width));
}

export const layoutImageTray = (tray: Tray, trayWidth: number) =>
  place(tray, imageRows(tray.items.length, trayWidth));

export function trayCardWidth(count: number, trayWidth = TRAY_WIDTH, oneRow: OneRow = false) {
  return screenRows(count, trayWidth, oneRow).width;
}

// No wider than lets `visible` of them show across the tray
export function rowCardWidthFor(trayHeight: number, trayWidth: number, visible: number) {
  const tall = ((trayHeight - 2 * TRAY_PADDING) * CARD_WIDTH) / CARD_HEIGHT;
  const across = (trayWidth - 2 * TRAY_PADDING) / (visible + (visible - 1) * GAP_SHARE);
  return Math.max(0, Math.min(tall, across));
}

export function trayRowWidth(count: number, cardWidth: number) {
  const { stepX } = screenRows(count, TRAY_WIDTH, cardWidth);
  return 2 * TRAY_PADDING + (count ? cardWidth + (count - 1) * stepX : 0);
}

export function layoutTray(tray: Tray, trayWidth = TRAY_WIDTH, oneRow: OneRow = false) {
  return place(tray, screenRows(tray.items.length, trayWidth, oneRow));
}

// `point` is the dropped card's center, from the tray's corner
export function trayDropIndex(
  tray: Tray,
  draggedId: string,
  point: Point,
  trayWidth = TRAY_WIDTH,
  oneRow: OneRow = false
) {
  const placements = layoutTray(tray, trayWidth, oneRow);
  if (!placements.length) return 0;
  // The rows overlap, so it's in the one whose middle is nearest
  const off = (p: CardPlacement) => Math.abs(p.y + p.height / 2 - point.y);
  const { y } = placements.reduce((near, p) => (off(p) < off(near) ? p : near));
  const others = placements.filter((p) => p.item.id !== draggedId);
  const before = others.filter((p) => p.y === y && p.x + p.width / 2 < point.x).length;
  if (y === placements[0].y) return before;
  // Where the front row starts once it's in: a card from the back row, or a new one, moves it
  const { columns } = screenRows(others.length + 1, trayWidth, oneRow);
  return Math.min(others.length, columns + before);
}

export function insertTrayCard(tray: Tray, item: CardItem, index = tray.items.length) {
  if (tray.items.length >= MAX_TRAY_CARDS) {
    return { error: `The Card Tray Is Full (${MAX_TRAY_CARDS} Cards)` };
  }
  const items = [...tray.items];
  items.splice(index, 0, item);
  return { ...tray, items };
}

export function importTrayCards(tray: Tray, items: CardItem[]) {
  const room = Math.max(MAX_TRAY_CARDS - tray.items.length, 0);
  const left = items.length - room;
  const errors =
    left > 0
      ? [`${left} ${left === 1 ? 'Card' : 'Cards'} Didn't Fit (${MAX_TRAY_CARDS} in the Card Tray)`]
      : [];
  const added = items.slice(0, room);
  return {
    tray: added.length ? { ...tray, enabled: true, items: [...tray.items, ...added] } : tray,
    errors,
  };
}

// The tray as it was when the card is already there: a new one would be a step to undo
export function moveTrayCard(tray: Tray, id: string, index: number): Tray {
  const item = tray.items.find((i) => i.id === id);
  if (!item || tray.items[index] === item) return tray;
  const items = tray.items.filter((i) => i.id !== id);
  items.splice(index, 0, item);
  return { ...tray, items };
}

export function mapTray(tray: Tray, change: (item: CardItem) => CardItem | null): Tray {
  return { ...tray, items: tray.items.flatMap((i) => change(i) ?? []) };
}
