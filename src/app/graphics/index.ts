import blank from './blank';
import type { BlankCanvas } from './blank/model';
import grid from './grid';
import type { Grid } from './grid/model';
import tierList from './tier-list';
import type { TierList } from './tier-list/model';
import type { GraphicType } from './types';

// In the board type dropdown's order. To add one, see docs/notes/graphic-types.md.
export const GRAPHIC_TYPES = [tierList, grid, blank];

export type Graphic = TierList | Grid | BlankCanvas;
export type GraphicKind = Graphic['kind'];

// Typed for any graphic, so the editor can call it without narrowing; it's only ever given
// graphics of its own kind
export function typeOf(kind: GraphicKind) {
  return GRAPHIC_TYPES.find((t) => t.kind === kind) as unknown as GraphicType<Graphic>;
}
