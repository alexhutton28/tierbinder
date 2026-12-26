// Changing its shape means bumping `version` and converting older saves in parseSaved; a
// graphic's own new settings can instead be filled in by its `parse`

import { typeOf, type Graphic, type GraphicKind } from './graphics';

export type TierBinderDoc = {
  version: 3;
  // Its board is always in `graphics`
  kind: GraphicKind;
  graphics: Partial<Record<GraphicKind, Graphic>>;
};

export function newDoc(): TierBinderDoc {
  return { version: 3, kind: 'tier-list', graphics: { 'tier-list': typeOf('tier-list').create() } };
}

export function currentGraphic(doc: TierBinderDoc): Graphic {
  return doc.graphics[doc.kind]!;
}

export function showing(doc: TierBinderDoc, kind: GraphicKind): TierBinderDoc {
  if (doc.kind === kind) return doc;
  const graphics = { ...doc.graphics, [kind]: doc.graphics[kind] ?? typeOf(kind).create() };
  return { ...doc, kind, graphics };
}

export function parseGraphic(value: unknown): Graphic | null {
  const kind = (value as { kind?: string } | null | undefined)?.kind;
  const type = kind ? typeOf(kind as GraphicKind) : undefined;
  return type?.parse(value) ?? null;
}

export function parseSaved(value: unknown): TierBinderDoc | null {
  const saved = value as {
    version?: number;
    kind?: string;
    graphic?: unknown;
    graphics?: Record<string, unknown>;
  } | null;
  // Version 1 was a tier list on its own ({ version: 1, kind: 'tier-list', ...the list });
  // version 2 had one graphic ({ version: 2, graphic })
  if (saved?.version === 1 || saved?.version === 2) {
    const graphic = parseGraphic(saved.version === 1 ? saved : saved.graphic);
    return graphic && { version: 3, kind: graphic.kind, graphics: { [graphic.kind]: graphic } };
  }
  if (saved?.version !== 3 || !saved.graphics) return null;
  const graphics: TierBinderDoc['graphics'] = {};
  for (const value of Object.values(saved.graphics)) {
    const graphic = parseGraphic(value);
    if (graphic) graphics[graphic.kind] = graphic as never;
  }
  const kind = saved.kind as GraphicKind;
  if (!typeOf(kind)) return null;
  graphics[kind] ??= typeOf(kind).create() as never;
  return { version: 3, kind, graphics };
}
