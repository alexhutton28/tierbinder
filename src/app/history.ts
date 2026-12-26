import { typeOf, type Graphic } from './graphics';

export const HISTORY_LIMIT = 100;
export type History = { past: Graphic[]; future: Graphic[] };
export const NO_HISTORY: History = { past: [], future: [] };

export function cardIds(g: Graphic) {
  return new Set([
    ...typeOf(g.kind)
      .layout(g)
      .map((p) => p.item.id),
    ...g.tray.items.map((i) => i.id),
  ]);
}

// A change to any of it is always a step of its own, never merged
export function cardsAndInk(g: Graphic) {
  return JSON.stringify([
    typeOf(g.kind)
      .layout(g)
      .map((p) => [p.item.id, p.x, p.y]),
    g.tray.items.map((i) => i.id),
    'strokes' in g ? g.strokes.length : 0,
    // A tier or slot added or removed, even an empty one
    'tiers' in g ? g.tiers.map((t) => t.id) : 0,
    'slots' in g ? g.slots.map((s) => s.id) : 0,
  ]);
}

// Undo leaves these as they are
export function toolSettings(g: Graphic): Partial<Graphic> {
  const keys = (typeOf(g.kind).toolSettings ?? []) as (keyof Graphic)[];
  return Object.fromEntries(keys.map((k) => [k, g[k]]));
}

export function toolsOnly(before: Graphic, now: Graphic) {
  const tools = new Set<string>((typeOf(now.kind).toolSettings ?? []) as string[]);
  return Object.keys(now).every(
    (k) => tools.has(k) || now[k as keyof Graphic] === before[k as keyof Graphic]
  );
}
