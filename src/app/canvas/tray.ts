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

// Design pixels: a row of full-size cards makes it about as tall as a tier
const TRAY_PADDING = 15;
// A share of a card's width
const GAP_SHARE = 0.1;
// How far cards shrink to stay in one row, as a share of full size, before a second row
// starts at that size
const MIN_ROW_SHARE = 0.75;
const MAX_ROWS = 2;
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

// The cards' width in design pixels; false, it's the grid of up to two rows
export type OneRow = false | number;

const widthFor = (columns: number, inner: number) =>
  Math.min(CARD_WIDTH, inner / (columns + (columns - 1) * GAP_SHARE));
const columnsAt = (width: number, inner: number) =>
  Math.max(1, Math.floor((inner + width * GAP_SHARE) / (width * (1 + GAP_SHARE))));

// At TRAY_WIDTH: up to 10 cards at full size in one row, then shrinking to fit it down to
// MIN_ROW_SHARE (14 cards), then a second row at that size (up to 28), then both rows
// shrinking (48 are two rows of 24, about 45% of full size)
function grid(count: number, trayWidth: number, oneRow: OneRow = false) {
  if (oneRow) {
    const width = oneRow;
    return {
      columns: Math.max(1, count),
      rows: 1,
      width,
      height: (width * CARD_HEIGHT) / CARD_WIDTH,
      gap: width * GAP_SHARE,
    };
  }
  const inner = trayWidth - 2 * TRAY_PADDING;
  const minWidth = CARD_WIDTH * MIN_ROW_SHARE;
  let columns = Math.max(1, count);
  let width = widthFor(columns, inner);
  if (width < minWidth) {
    columns = columnsAt(minWidth, inner);
    width = minWidth;
    if (count > MAX_ROWS * columns) {
      columns = Math.ceil(count / MAX_ROWS);
      width = widthFor(columns, inner);
    }
  }
  const rows = Math.max(1, Math.ceil(count / columns));
  const height = (width * CARD_HEIGHT) / CARD_WIDTH;
  const gap = width * GAP_SHARE;
  return { columns, rows, width, height, gap };
}

// Rounded to whole pixels so exports are; the padding below the cards takes the difference
export function trayHeight(count: number, trayWidth = TRAY_WIDTH, oneRow: OneRow = false) {
  const { rows, height, gap } = grid(count, trayWidth, oneRow);
  return Math.round(2 * TRAY_PADDING + rows * height + (rows - 1) * gap);
}

export function trayCardWidth(count: number, trayWidth = TRAY_WIDTH, oneRow: OneRow = false) {
  return grid(count, trayWidth, oneRow).width;
}

// No wider than lets `visible` of them show across the tray
export function rowCardWidthFor(trayHeight: number, trayWidth: number, visible: number) {
  const tall = ((trayHeight - 2 * TRAY_PADDING) * CARD_WIDTH) / CARD_HEIGHT;
  const across = (trayWidth - 2 * TRAY_PADDING) / (visible + (visible - 1) * GAP_SHARE);
  return Math.max(0, Math.min(tall, across));
}

export function trayRowWidth(count: number, cardWidth: number) {
  const { width, gap } = grid(count, TRAY_WIDTH, cardWidth);
  return 2 * TRAY_PADDING + count * width + Math.max(0, count - 1) * gap;
}

export function layoutTray(
  tray: Tray,
  trayWidth = TRAY_WIDTH,
  oneRow: OneRow = false
): CardPlacement[] {
  const { columns, width, height, gap } = grid(tray.items.length, trayWidth, oneRow);
  return tray.items.map((item, i) => ({
    item,
    x: TRAY_PADDING + (i % columns) * (width + gap),
    y: TRAY_PADDING + Math.floor(i / columns) * (height + gap),
    width,
    height,
  }));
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
  // Above the first row or below the last counts as in it, so only x decides there
  const first = placements[0];
  const last = placements[placements.length - 1];
  const y = Math.max(first.y, Math.min(last.y + last.height, point.y));
  return placements
    .filter((p) => p.item.id !== draggedId)
    .filter((p) => p.y + p.height < y || (p.y <= y && p.x + p.width / 2 < point.x)).length;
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
