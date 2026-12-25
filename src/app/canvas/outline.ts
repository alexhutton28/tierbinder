import { PETREL_50, PETREL_950 } from '../color';
import { CARD_WIDTH } from './size';

// In design pixels, but the ring and edge are never thinner on screen than `minRing` and
// `minEdge` (on-screen pixels), so a phone's small board still shows both. A light ring
// with a dark edge, so one of them shows on any board or card color (see Exceptions in
// design/hutton-design-system.md).
const OUTLINE = {
  gap: 1.5,
  ring: 2,
  edge: 1,
  radius: 5,
  minRing: 1.5,
  minEdge: 1,
  ringColor: PETREL_50,
  edgeColor: PETREL_950,
};

// Each stroke is drawn on a path centered in its own band
export function outlineRings(
  box: { x: number; y: number; width: number; height: number },
  scale: number
) {
  const ringWidth = Math.max(OUTLINE.ring, OUTLINE.minRing / scale);
  const edgeWidth = Math.max(OUTLINE.edge, OUTLINE.minEdge / scale);
  const ring = (offset: number) => ({
    x: box.x - offset,
    y: box.y - offset,
    width: box.width + 2 * offset,
    height: box.height + 2 * offset,
    // Rounder around an enlarged card, whose own corners are
    cornerRadius: OUTLINE.radius * Math.max(1, box.width / CARD_WIDTH) + offset,
  });
  return [
    {
      ...ring(OUTLINE.gap + ringWidth + edgeWidth / 2),
      stroke: OUTLINE.edgeColor,
      strokeWidth: edgeWidth,
    },
    {
      ...ring(OUTLINE.gap + ringWidth / 2),
      stroke: OUTLINE.ringColor,
      strokeWidth: ringWidth,
    },
  ];
}
