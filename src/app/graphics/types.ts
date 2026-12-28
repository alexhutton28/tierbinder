import type React from 'react';
import type { CardItem } from '../cards';
import type { ShapeId } from '../canvas/size';
import type { ResolvedGroup } from '../importText';
import type { Direction } from '../canvas/keyboard';

// The editor (Editor.tsx) owns everything graphics share: the stage, export, autosave,
// search, the card menu, selection, undo and the card tray. A graphic type owns its
// document, how it draws, its settings, its tools, and where cards go.

// In the board's design pixels
export type Point = { x: number; y: number };

// The top-left corner and the box the card takes, in drawing order (later cards on top)
export type CardPlacement = {
  item: CardItem;
  // The one of `targets` it's in, where they're places (tiers, slots)
  targetIndex?: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

// The changed graphic, or why the card couldn't go there
export type Placed<G> = G | { error: string };

export type CanvasProps<G> = {
  graphic: G;
  // Inter Black once it's loaded, for canvas text
  fontFamily: string;
  // Figtree once it's loaded, for editor-only text drawn on the board
  interfaceFont: string;
  // On-screen pixels per design pixel, so editor-only marks keep their on-screen size
  scale: number;
  onChange: (graphic: G) => void;
  onSelect: (id: string | null) => void;
  // In the stage's on-screen pixels
  onCardMenu: (id: string, x: number, y: number) => void;
  // The card's top-left corner, in design pixels. True if the editor took it (dropped in
  // the card tray), in which case the graphic leaves it be.
  onCardDrop: (id: string, x: number, y: number) => boolean;
  // The board's card width, or over the card tray, the tray's (CardNode's dragWidth)
  cardDragWidth: (center: Point) => number;
  // Added from the sidebar but not shown yet (CardNode's `hidden`)
  arriving: ReadonlySet<string>;
  // Also moves the selected card there, through `moveCardTo`. `emptySpace`: pressed on
  // nothing but the board, not a label, which only picks the target.
  onPickTarget: (index: number, emptySpace: boolean) => void;
  // Drawn over the others (`selectedLast`)
  selectedId: string | null;
  // `key` is one of the graphic's own settings
  onEditSetting: (key: string) => void;
  // A double click on a place cards go, whose first click has already made it the target
  onFindCards: () => void;
  // One of the graphic's own (Toolbar), or DEFAULT_TOOL
  tool: string;
};

export const DEFAULT_TOOL = 'move';

export type ToolbarProps<G> = {
  graphic: G;
  onChange: (change: (graphic: G) => G) => void;
  tool: string;
  onTool: (tool: string) => void;
};

export type SettingsProps<G> = {
  graphic: G;
  onChange: (change: (graphic: G) => G) => void;
  // `n` changes with every request
  focus: { key: string; n: number } | null;
  // `undo` only together with the change to the graphic it reports, in the same handler
  onNotify: (message: string, options?: { undo?: boolean }) => void;
  // Whether the game's cards can be cut to their top halves (gameCards.ts)
  halves: boolean;
};

export type GraphicType<G extends { kind: string }> = {
  kind: G['kind'];
  label: string;
  // As in "Add to tier"
  targetNoun: string;
  create: () => G;
  // Null if it doesn't have the shape this version expects
  parse: (value: unknown) => G | null;
  // Konva layers, drawn inside the editor's stage. Cards should use canvas/CardNode.
  Canvas: React.ComponentType<CanvasProps<G>>;
  // Rows in the Customize tab's Style section, after its own sections
  BoardSettings: React.ComponentType<SettingsProps<G>>;
  // Sections of the Customize tab, after Board: each a `flex flex-col gap-3` div with its
  // heading first, controls before toggles but for a toggle that shows the controls under it
  Settings: React.ComponentType<SettingsProps<G>>;
  Toolbar?: React.ComponentType<ToolbarProps<G>>;
  // Saved with the board, but left be by undo (the pen's color)
  toolSettings?: (keyof G)[];
  // If not CARD_WIDTH
  cardWidth?: (graphic: G) => number;
  layout: (graphic: G) => CardPlacement[];
  // For screen readers, to whom the canvas is one image. `note` is for anything else there
  // (ink).
  describe: (graphic: G) => { name: string; items: CardItem[]; note?: string }[];
  // Words on the board besides its places' names, for screen readers
  title?: (graphic: G) => string;
  // Left, right, Home and End go through the whole board's cards in order rather than one
  // place's (the grid, whose slots hold one each)
  onePlace?: true;
  // The card menu has Duplicate Card, for its cards and the card tray's (the grid only, as Alex
  // asked: not tier lists or the blank canvas)
  duplicates?: true;
  // Null removes the card
  mapCards: (graphic: G, change: (item: CardItem) => CardItem | null) => G;
  // Clear Board: cards and ink gone, styles (names, colors, card size) kept
  hasContents: (graphic: G) => boolean;
  clear: (graphic: G) => G;
  // Reset Board Styles: a new board's styles (names, colors, card size, the card tray's
  // color), everything on it, its tools and the card tray's cards kept
  restyle: (graphic: G) => G;
  // Everything on the board kept, and still on it
  reshape: (graphic: G, shape: ShapeId) => G;
  // The Add to choices. An `id` if targets can come and go (tiers), so the chosen one stays
  // chosen as the others change.
  targets: (graphic: G) => { id?: string; name: string; color?: string }[];
  // For the board menu's Clear
  targetAt?: (graphic: G, point: Point) => number;
  // The cards go to the end of the card tray. Null when the target is empty.
  clearTarget?: (graphic: G, index: number) => { graphic: G; moved: number; left: number } | null;
  // Where `addCard` would put a card, for targets that fill up (the grid's slots). The Add
  // to choice shows it.
  openTarget?: (graphic: G, index: number) => number;
  addCard: (graphic: G, item: CardItem, target: number) => Placed<G>;
  // Without it (the blank canvas, whose targets have no place), clicking does nothing more
  // than pick the target
  moveCardTo?: (graphic: G, id: string, target: number) => G;
  // Alt+arrows; `small` with Shift. The graphic as it was where the card can't go further,
  // or null for down past the board's foot, where the editor takes it into the card tray.
  nudgeCard: (graphic: G, id: string, direction: Direction, small: boolean) => G | null;
  // Next to the card with this id: Unsplit's bottom half, Duplicate Card's copy
  addBeside: (graphic: G, id: string, item: CardItem) => Placed<G>;
  // `point` is the pointer's, or the card's center when it's `held`: dragged there itself
  // (from the card tray) rather than from the sidebar, so the board showed where it would go
  dropCard: (graphic: G, item: CardItem, point: Point, held?: boolean) => Placed<G>;
  // Where import's cards before the first `#` go
  ungroupedImport: 'tray' | 'board';
  importCards: (graphic: G, groups: ResolvedGroup[]) => { graphic: G; errors: string[] };
};

// Only the drawing order: the graphic's own order is kept
export function selectedLast<T extends { item: { id: string } }>(cards: T[], id: string | null) {
  const at = id === null ? -1 : cards.findIndex((c) => c.item.id === id);
  return at < 0 ? cards : [...cards.slice(0, at), ...cards.slice(at + 1), cards[at]];
}
