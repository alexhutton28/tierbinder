import type { GraphicType } from '../types';
import GridCanvas from './GridCanvas';
import GridSettings, { GridBoardSettings } from './GridSettings';
import {
  addBeside,
  addCard,
  defaultGrid,
  emptySlotFrom,
  gridLayout,
  importCards,
  layoutCards,
  moveCard,
  nearestSlot,
  nudgeCard,
  parseGrid,
  restyle,
  shownTitle,
  type Grid,
} from './model';

const slotName = (name: string, index: number) => name.trim() || `Slot ${index + 1}`;

const grid: GraphicType<Grid> = {
  kind: 'grid',
  label: 'Grid',
  targetNoun: 'slot',
  create: () => defaultGrid(),
  parse: parseGrid,
  Canvas: GridCanvas,
  BoardSettings: GridBoardSettings,
  Settings: GridSettings,
  cardWidth: (g) => gridLayout(g).width,
  layout: layoutCards,
  describe: (g) =>
    g.slots.map((s, i) => ({ name: slotName(s.name, i), items: s.item ? [s.item] : [] })),
  title: shownTitle,
  onePlace: true,
  duplicates: true,
  mapCards: (g, change) => ({
    ...g,
    slots: g.slots.map((s) => (s.item ? { ...s, item: change(s.item) } : s)),
  }),
  hasContents: (g) => g.slots.some((s) => s.item),
  clear: (g) => ({ ...g, slots: g.slots.map((s) => ({ ...s, item: null })) }),
  restyle,
  reshape: (g, shape) => ({ ...g, shape }),
  targets: (g) => g.slots.map((s, i) => ({ id: s.id, name: slotName(s.name, i) })),
  openTarget: (g, index) => {
    const open = emptySlotFrom(g, index);
    return open < 0 ? index : open;
  },
  addCard,
  moveCardTo: moveCard,
  nudgeCard: (g, id, direction) => nudgeCard(g, id, direction),
  addBeside,
  dropCard: (g, item, point) => addCard(g, item, nearestSlot(g, point)),
  ungroupedImport: 'board',
  importExample: 'Pikachu ex SSP 57\nMew ex MEW 151\nAlakazam\n# Jul\nDragapult ex TWM 130',
  importCards,
};

export default grid;
