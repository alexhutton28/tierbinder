import { typeOf, type Graphic } from './graphics';

// How many steps each board keeps to undo
export const HISTORY_LIMIT = 100;
export type History = { past: Graphic[]; future: Graphic[] };
export const NO_HISTORY: History = { past: [], future: [] };

// Every card id on a board and in its card tray
export function cardIds(g: Graphic) {
  return new Set([
    ...typeOf(g.kind)
      .layout(g)
      .map((p) => p.item.id),
    ...g.tray.items.map((i) => i.id),
  ]);
}

// Where every card is and how much ink there is: a change to any of it (a card added,
// moved or removed, a stroke) is always a step of its own, never merged
export function cardsAndInk(g: Graphic) {
  return JSON.stringify([
    typeOf(g.kind)
      .layout(g)
      .map((p) => [p.item.id, p.x, p.y]),
    g.tray.items.map((i) => i.id),
    'strokes' in g ? g.strokes.length : 0,
    // A tier added or removed, even an empty one
    'tiers' in g ? g.tiers.map((t) => t.id) : 0,
  ]);
}

// The tools' settings on a board (the pen's color), which undo leaves as they are
export function toolSettings(g: Graphic): Partial<Graphic> {
  const keys = (typeOf(g.kind).toolSettings ?? []) as (keyof Graphic)[];
  return Object.fromEntries(keys.map((k) => [k, g[k]]));
}

// Whether a change only touched the tools' settings
export function toolsOnly(before: Graphic, now: Graphic) {
  const tools = new Set<string>((typeOf(now.kind).toolSettings ?? []) as string[]);
  return Object.keys(now).every(
    (k) => tools.has(k) || now[k as keyof Graphic] === before[k as keyof Graphic]
  );
}
