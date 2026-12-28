import { newId, parseCardItem, type CardItem } from '../../cards';
import { PETREL_400, PETREL_850, PETREL_900, fromOldDefault, parseColor } from '../../color';
import type { ResolvedGroup } from '../../importText';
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
import type { CardPlacement } from '../types';
import type { Direction } from '../../canvas/keyboard';

export type Tier = {
  id: string;
  name: string;
  color: string;
  items: CardItem[];
};

export type TierList = {
  kind: 'tier-list';
  shape: ShapeId;
  background: string;
  border: string;
  // One of LABEL_WIDTHS
  labelWidth: number;
  tierCardBorders: boolean;
  tiers: Tier[];
  tray: Tray;
};

// Tiers share the board's height: up to FULL_SIZE_TIERS of them hold full-size cards, and
// past that the cards shrink with the rows
export const MIN_TIERS = 1;
export const MAX_TIERS = 8;
const FULL_SIZE_TIERS = 4;

export const DEFAULT_GAP = 25;

// Design pixels
export const LABEL_WIDTHS = [70, 120, 170] as const;
export const LABEL_WIDTH_NAMES = ['Narrow', 'Medium', 'Wide'] as const;
const DEFAULT_LABEL_WIDTH = 170;

// `x` in design pixels from the board's left edge
export function nearestLabelWidth(x: number) {
  return LABEL_WIDTHS.reduce((best, w) => (Math.abs(w - x) < Math.abs(best - x) ? w : best));
}
// Between the label and the first card, and between a full row's last card and the board's
// edge
export const CARDS_PADDING = 20;
const cardsLeft = (list: TierList) => list.labelWidth + CARDS_PADDING;
const cardsAreaWidth = (list: TierList) => boardWidth(list.shape) - cardsLeft(list) - CARDS_PADDING;
export const SEPARATOR_WIDTH = 3;

// One for each tier of a new list
export const DEFAULT_TIER_COLORS = ['#f0392b', '#f78c1e', '#ffcb2e', '#3cc65a'];
// A new list's names before December 25, 2026: a board still holding them counts as unnamed
const OLD_DEFAULT_NAMES = ['Goated', 'Solid', 'Mid', 'Fraud'];
// Blue, purple, pink and gray: board colors, not the palette's, but for Petrel 400
const ADDED_TIER_COLORS = ['#2e9df7', '#8b5cf6', '#f25fa5', PETREL_400];
// The eighth tier's gray before the color pass (#9), a shade from Petrel 400
// (fromOldDefault)
const OLD_EIGHTH_TIER_COLOR = '#8a9aa5';
export const TIER_COLORS = [...DEFAULT_TIER_COLORS, ...ADDED_TIER_COLORS];

const LETTER_TIERS = ['S', 'A', 'B', 'C', 'D', 'E', 'F', 'G'];

export function defaultTierStyle(index: number) {
  return { name: LETTER_TIERS[index], color: TIER_COLORS[index] };
}

const lettered = (tiers: Tier[]) => tiers.every((t, i) => t.name === LETTER_TIERS[i]);

// All still have their place's letter, or all an old board's word. Not a mix: a word among
// letters was typed.
const unnamed = (tiers: Tier[]) =>
  lettered(tiers) || tiers.every((t, i) => t.name === OLD_DEFAULT_NAMES[i]);

export function tierHeight(list: TierList) {
  return BOARD_HEIGHT / list.tiers.length;
}

export function tierCardWidth(count: number) {
  return CARD_WIDTH * Math.min(1, FULL_SIZE_TIERS / count);
}

// design/theme.css, since canvas colors can't read the CSS variables: Storm 800, Petrel 850
// and Petrel 900
const DEFAULT_BACKGROUND = '#2a4352';
const DEFAULT_TRAY_COLOR = PETREL_850;
const DEFAULT_BORDER = PETREL_900;

export function defaultTierList(): TierList {
  return {
    kind: 'tier-list',
    shape: DEFAULT_SHAPE,
    background: DEFAULT_BACKGROUND,
    border: DEFAULT_BORDER,
    labelWidth: DEFAULT_LABEL_WIDTH,
    tierCardBorders: false,
    tiers: DEFAULT_TIER_COLORS.map((_, i) => ({ id: newId(), ...defaultTierStyle(i), items: [] })),
    tray: defaultTray(DEFAULT_TRAY_COLOR),
  };
}

// Shrinks (negative overlaps) once the cards no longer fit
function tierGap(count: number, width: number, area: number) {
  const gap = (DEFAULT_GAP * width) / CARD_WIDTH;
  if (count < 2) return gap;
  return Math.min(gap, (area - width * count) / (count - 1));
}

export type TierPlacement = CardPlacement & { targetIndex: number };

export function layoutCards(list: TierList): TierPlacement[] {
  const rowHeight = tierHeight(list);
  const width = tierCardWidth(list.tiers.length);
  const height = (width * CARD_HEIGHT) / CARD_WIDTH;
  const area = cardsAreaWidth(list);
  const left = cardsLeft(list);
  return list.tiers.flatMap((tier, tierIndex) => {
    const gap = tierGap(tier.items.length, width, area);
    const y = tierIndex * rowHeight + (rowHeight - height) / 2;
    return tier.items.map((item, i) => ({
      item,
      targetIndex: tierIndex,
      x: left + i * (width + gap),
      y,
      width,
      height,
    }));
  });
}

export function tierAt(list: TierList, y: number) {
  return Math.max(0, Math.min(list.tiers.length - 1, Math.floor(y / tierHeight(list))));
}

// `dragged`'s center decides: before the first other card whose center is to its right
export function dropTarget(list: TierList, draggedId: string, x: number, y: number) {
  const tierIndex = tierAt(list, y);
  const others = layoutCards(list).filter(
    (p) => p.targetIndex === tierIndex && p.item.id !== draggedId
  );
  const index = others.filter((p) => p.x + p.width / 2 < x).length;
  return { tierIndex, index };
}

export type TierSpot = { tierIndex: number; index: number };

// How much of a held card's slot shows at least where cards overlap, a share of its width
const SLOT_SHOWN = 0.4;
// The most of the row's spare width that takes, a share, so the squeezed cards still show
// apart (a Story board's rows have little)
const SLOT_ROOM = 0.6;
// The least the cards beside the slot are squeezed to, a share of sharing that width evenly
const MIN_SHARE = 0.5;

// A tier's row while a card is held over place `index` of it, beside its `count` others: the
// slot is where the card would land, but near a crowded row's ends, where it's moved in just
// enough for part of it to show.
function heldRow(list: TierList, count: number, index: number) {
  const width = tierCardWidth(list.tiers.length);
  const left = cardsLeft(list);
  const step = width + tierGap(count + 1, width, cardsAreaWidth(list));
  // The last place's, from the first's
  const end = count * step;
  const between = index > 0 && index < count;
  const spare = between ? end - width : end;
  const shown = Math.max(0, Math.min(width * SLOT_SHOWN, spare * SLOT_ROOM));
  let slot = index * step;
  // Of the last card before the slot, and the first after it
  let before = slot - step;
  let after = slot + step;
  // Two cards and a gap may not fit at all (a Story board's wider labels)
  if (between && shown > 0) {
    const share = count > 2 ? ((spare - shown) / (count - 2)) * MIN_SHARE : 0;
    const inset = (width + shown) / 2;
    slot = Math.max(slot, inset + share * (index - 1));
    slot = Math.min(slot, end - inset - share * (count - index - 1));
    before = Math.min(before, slot - inset);
    after = Math.max(after, slot + inset);
  } else if (!between) {
    before = Math.min(before, end - shown);
    after = Math.max(after, shown);
  }
  return {
    slotX: left + slot,
    cardX: (i: number) => {
      if (i < index) return left + (index > 1 ? (before * i) / (index - 1) : 0);
      const last = count - 1;
      return left + (last > index ? after + ((end - after) * (i - index)) / (last - index) : end);
    },
  };
}

// Where a card held with its center at `x`, `y` would go: the place whose slot, as
// `layoutAround` draws it, is nearest
export function heldTarget(list: TierList, heldId: string, x: number, y: number): TierSpot {
  const tierIndex = tierAt(list, y);
  const count = list.tiers[tierIndex].items.filter((i) => i.id !== heldId).length;
  const corner = x - tierCardWidth(list.tiers.length) / 2;
  let index = 0;
  let nearest = Infinity;
  for (let i = 0; i <= count; i++) {
    const off = Math.abs(heldRow(list, count, i).slotX - corner);
    if (off < nearest) {
      nearest = off;
      index = i;
    }
  }
  return { tierIndex, index };
}

// Whether a card held with its center at `x`, `y` has yet to leave its own place, by half the
// way to the next: near a crowded row's ends its slot isn't quite there
export function barelyMoved(list: TierList, id: string, x: number, y: number) {
  const placements = layoutCards(list);
  const own = placements.find((p) => p.item.id === id);
  if (!own || tierAt(list, y) !== own.targetIndex) return false;
  const row = placements.filter((p) => p.targetIndex === own.targetIndex);
  const step = row.length > 1 ? row[1].x - row[0].x : own.width;
  return Math.abs(x - own.x - own.width / 2) < step / 2;
}

export const spotOf = (list: TierList, id: string): TierSpot | null => {
  const tierIndex = list.tiers.findIndex((t) => t.items.some((i) => i.id === id));
  if (tierIndex < 0) return null;
  return { tierIndex, index: list.tiers[tierIndex].items.findIndex((i) => i.id === id) };
};

// The other cards while one is held over `spot`, with its slot between them. `spot` is null
// off the board: they close up.
export function layoutAround(list: TierList, heldId: string, spot: TierSpot | null) {
  const cards = layoutCards({
    ...list,
    tiers: list.tiers.map((t) => ({ ...t, items: t.items.filter((i) => i.id !== heldId) })),
  });
  if (!spot) return { cards, slot: null };
  const width = tierCardWidth(list.tiers.length);
  const height = (width * CARD_HEIGHT) / CARD_WIDTH;
  const count = cards.filter((p) => p.targetIndex === spot.tierIndex).length;
  const { slotX, cardX } = heldRow(list, count, spot.index);
  let i = 0;
  return {
    cards: cards.map((p) => (p.targetIndex === spot.tierIndex ? { ...p, x: cardX(i++) } : p)),
    slot: {
      x: slotX,
      y: spot.tierIndex * tierHeight(list) + (tierHeight(list) - height) / 2,
      width,
      height,
    },
  };
}

// The list as it was when the card is already there: a new one would be a step to undo
export function moveCard(list: TierList, id: string, tierIndex: number, index: number) {
  const item = list.tiers.flatMap((t) => t.items).find((i) => i.id === id);
  if (!item || list.tiers[tierIndex].items[index] === item) return list;
  const tiers = list.tiers.map((t) => ({ ...t, items: t.items.filter((i) => i.id !== id) }));
  tiers[tierIndex].items.splice(index, 0, item);
  return { ...list, tiers };
}

// Null past the last tier's foot, where the editor's card tray is
export function nudgeCard(list: TierList, id: string, direction: Direction): TierList | null {
  const tierIndex = list.tiers.findIndex((t) => t.items.some((i) => i.id === id));
  if (tierIndex < 0) return list;
  const { items } = list.tiers[tierIndex];
  const index = items.findIndex((i) => i.id === id);
  if (direction === 'left' || direction === 'right') {
    const to = index + (direction === 'right' ? 1 : -1);
    return to < 0 || to >= items.length ? list : moveCard(list, id, tierIndex, to);
  }
  const to = tierIndex + (direction === 'down' ? 1 : -1);
  if (to < 0) return list;
  if (to >= list.tiers.length) return null;
  return moveCard(list, id, to, Math.min(index, list.tiers[to].items.length));
}

export function insertCard(list: TierList, item: CardItem, tierIndex: number, index: number) {
  const tiers = list.tiers.map((t, i) => {
    if (i !== tierIndex) return t;
    const items = [...t.items];
    items.splice(index, 0, item);
    return { ...t, items };
  });
  return { ...list, tiers };
}

export function addBeside(list: TierList, id: string, item: CardItem) {
  const tierIndex = list.tiers.findIndex((t) => t.items.some((i) => i.id === id));
  if (tierIndex < 0) return list;
  const index = list.tiers[tierIndex].items.findIndex((i) => i.id === id);
  return insertCard(list, item, tierIndex, index + 1);
}

// While no tier has been named, they all take their place's letter, so a fifth tier is D
// (and an old board's Goated, Solid, Mid, Fraud become S, A, B, C); otherwise the others
// keep theirs. A tier given a `name` (an import's) leaves the others be. Null when the list is
// full.
export function addTier(list: TierList, name?: string): TierList | null {
  const count = list.tiers.length + 1;
  if (count > MAX_TIERS) return null;
  const used = new Set(list.tiers.map((t) => t.color.toLowerCase()));
  const color = TIER_COLORS.find((c) => !used.has(c)) ?? TIER_COLORS[count - 1];
  const tier = { id: newId(), color, items: [] };
  if (name === undefined && unnamed(list.tiers)) {
    return {
      ...list,
      tiers: [...list.tiers, { ...tier, name: '' }].map((t, i) => ({
        ...t,
        name: defaultTierStyle(i).name,
      })),
    };
  }
  const names = new Set(list.tiers.map((t) => t.name.trim()));
  // Among letters (one was removed), the first letter not in use
  const letter = [...names].every((n) => LETTER_TIERS.includes(n))
    ? LETTER_TIERS.find((l) => !names.has(l))
    : undefined;
  let n = count;
  while (names.has(`Tier ${n}`)) n++;
  return {
    ...list,
    tiers: [...list.tiers, { ...tier, name: name ?? letter ?? `Tier ${n}` }],
  };
}

// Its cards go to the end of the card tray, as many as fit. Null when it's the only tier.
export function removeTier(list: TierList, index: number) {
  const tier = list.tiers[index];
  if (!tier || list.tiers.length <= MIN_TIERS) return null;
  const { tray } = importTrayCards(list.tray, tier.items);
  const moved = tray.items.length - list.tray.items.length;
  return {
    list: { ...list, tiers: list.tiers.filter((_, i) => i !== index), tray },
    moved,
    left: tier.items.length - moved,
  };
}

// `to` is its place once moved. The same list when nothing moves.
export function moveTier(list: TierList, from: number, to: number): TierList {
  const count = list.tiers.length;
  if (from === to || from < 0 || to < 0 || from >= count || to >= count) return list;
  const tiers = [...list.tiers];
  const [tier] = tiers.splice(from, 1);
  tiers.splice(to, 0, tier);
  return { ...list, tiers };
}

// Its cards go to the end of the card tray, as many as fit; the rest are dropped. Null when
// it's already empty.
export function clearTier(list: TierList, index: number) {
  const tier = list.tiers[index];
  if (!tier?.items.length) return null;
  const { tray } = importTrayCards(list.tray, tier.items);
  const moved = tray.items.length - list.tray.items.length;
  return {
    list: {
      ...list,
      tiers: list.tiers.map((t, i) => (i === index ? { ...t, items: [] } : t)),
      tray,
    },
    moved,
    left: tier.items.length - moved,
  };
}

const plainName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

// Whether groups can fill a new list's tiers in the order given, though some are named like
// its letters: S+, S, A, B stay in that order. Not when two tiers would end up with one
// name, as B alone would (B, A, B, C).
function fillsInOrder(tiers: Tier[], groups: ResolvedGroup[]) {
  if (!lettered(tiers) || tiers.some((t) => t.items.length)) return false;
  const count = Math.min(MAX_TIERS, Math.max(tiers.length, groups.length));
  const names = LETTER_TIERS.slice(0, count).map((l, i) => plainName(groups[i]?.name ?? l));
  return new Set(names).size === count;
}

// A group named as a tier is goes in that tier, after the cards already in it. The others
// fill the tiers no group is named for, in order, renaming each if they have a name; past
// the last they add tiers, up to MAX_TIERS, and the rest are left out. A new list's tiers
// are filled in order whatever the names, where they can be (fillsInOrder).
export function importCards(list: TierList, groups: ResolvedGroup[]) {
  const { tiers: before } = list;
  const inOrder = fillsInOrder(before, groups);
  const named = groups.map(({ name }) =>
    inOrder || name === undefined
      ? -1
      : before.findIndex((t) => plainName(t.name) === plainName(name))
  );
  const others = groups.filter((_, i) => named[i] < 0);
  const free = before.map((_, i) => i).filter((i) => !named.includes(i));
  for (const group of others.slice(free.length)) {
    const added = addTier(list, group.name);
    if (!added) break;
    free.push(list.tiers.length);
    list = added;
  }
  const tiers = list.tiers.map((tier, i) => {
    const filling = others[free.indexOf(i)];
    const items = groups.filter((g, n) => named[n] === i || g === filling).flatMap((g) => g.items);
    // Adding tiers can rename the ones on default names, which a group just named
    const kept = named.includes(i) ? before[i].name : tier.name;
    const given = filling?.name;
    const name = given === undefined || plainName(given) === plainName(kept) ? kept : given;
    return { ...tier, name, items: [...tier.items, ...items] };
  });
  const errors =
    others.length > free.length ? [`Only ${MAX_TIERS} Tiers: The Extra Tiers Were Left Out`] : [];
  return { graphic: { ...list, tiers }, errors };
}

export function parseTierList(value: unknown): TierList | null {
  const list = value as TierList | null;
  if (
    list?.kind !== 'tier-list' ||
    !Array.isArray(list.tiers) ||
    list.tiers.length < MIN_TIERS ||
    list.tiers.length > MAX_TIERS ||
    !list.tiers.every((t) => typeof t?.name === 'string' && Array.isArray(t.items))
  ) {
    return null;
  }
  // Settings added after tier lists first shipped take their defaults
  return {
    kind: 'tier-list',
    shape: parseShape(list.shape),
    background: parseColor(list.background, DEFAULT_BACKGROUND),
    border: parseColor(list.border, DEFAULT_BORDER),
    labelWidth: LABEL_WIDTHS.find((w) => w === list.labelWidth) ?? DEFAULT_LABEL_WIDTH,
    tierCardBorders: list.tierCardBorders === true,
    // A shared board comes from anywhere, so only what a tier holds is kept, its cards
    // checked one by one
    tiers: list.tiers.map((t) => ({
      id: typeof t.id === 'string' && t.id ? t.id : newId(),
      name: t.name,
      color: fromOldDefault(
        parseColor(t.color, ADDED_TIER_COLORS.at(-1)!),
        OLD_EIGHTH_TIER_COLOR,
        PETREL_400
      ),
      items: t.items.map(parseCardItem).filter((item) => item !== null),
    })),
    tray: parseTray(list.tray, DEFAULT_TRAY_COLOR),
  };
}
