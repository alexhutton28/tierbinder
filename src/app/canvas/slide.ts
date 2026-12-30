import type Konva from 'konva';
import { easeOut, readDuration } from '../ui/motion';

type Spot = { x: number; y: number; scale: number; opacity?: number };
type Slide = { order: string; pan: number; shown: Map<string, Spot>; stop: () => void };

export const newSlide = (): Slide => ({ order: '', pan: 0, shown: new Map(), stop: () => {} });

// Without a frame for this long (ms: a hidden tab), the cards are put in place anyway
const STALLED = 1000;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Calls `place` every frame, starting now, with how far along it is (0 to 1), eased and as
// time goes (for a fade of its own length). Returns a function that stops it where it is.
export function runSlide(duration: number, place: (t: number, time: number) => void) {
  let frame = 0;
  let timer = 0;
  const begun = performance.now();
  const next = () => {
    frame = requestAnimationFrame(step);
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      cancelAnimationFrame(frame);
      place(1, 1);
    }, STALLED);
  };
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - begun) / duration));
    place(easeOut(t), t);
    if (t < 1) next();
    else clearTimeout(timer);
  };
  place(0, 0);
  next();
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}

// Between two spots. A card changing rows goes from one end of the tray to the other, so it
// fades out and in rather than crossing every other card. Dealing one row into two, which
// changes the size, moves them all together.
function between(from: Spot, to: Spot, t: number): Spot {
  const opacity = from.opacity ?? 1;
  if (from.y !== to.y && from.scale === to.scale) {
    return t < 0.5 ? { ...from, opacity: mix(opacity, 0, t * 2) } : { ...to, opacity: t * 2 - 1 };
  }
  return {
    x: mix(from.x, to.x, t),
    y: mix(from.y, to.y, t),
    scale: mix(from.scale, to.scale, t),
    opacity: mix(opacity, 1, t),
  };
}

// Slides the cards in `group` from where they were last shown to `spots`, when cards came,
// went or changed places. Called once React has put them there. A new card is already in
// its place, as is `held`, the selected card, which has the outline around it. `pan`: how far
// the row is scrolled now, which the removal of a card at its end changes; what looks still on
// screen then stays still.
export function slideCards(
  slide: Slide,
  group: Konva.Group,
  spots: Map<string, Spot>,
  held: string | null,
  pan: number
) {
  slide.stop();
  const order = [...spots.keys()].join(' ');
  const reordered = order !== slide.order;
  slide.order = order;
  const panned = pan - slide.pan;
  const from = new Map(
    [...slide.shown].map(([id, spot]) => [id, { ...spot, x: spot.x + panned }] as const)
  );
  slide.shown = new Map(spots);
  const nodes = new Map(group.getChildren().map((node) => [node.id(), node]));
  // A dragged card is out of the group, or follows the pointer
  const put = (id: string, spot: Spot) => {
    slide.shown.set(id, spot);
    const node = nodes.get(id);
    node?.opacity(spot.opacity ?? 1);
    if (!node || node.getParent() !== group || node.isDragging()) return;
    node.setAttrs({ x: spot.x, y: spot.y, scaleX: spot.scale, scaleY: spot.scale });
  };
  const moving = [...spots].flatMap(([id, to]) => {
    const start = from.get(id);
    const moved =
      start &&
      (start.x !== to.x ||
        start.y !== to.y ||
        start.scale !== to.scale ||
        (start.opacity ?? 1) < 1);
    return moved ? [{ id, start, to }] : [];
  });
  const duration = readDuration('--duration-drop');
  const place = (t: number) =>
    moving.forEach(({ id, start, to }) =>
      put(id, t >= 1 || id === held ? to : between(start, to, t))
    );
  if (!moving.length) return;
  // The tray itself changing size (the sidebar dragged or folded) moves them at once
  if (!reordered || !duration || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    place(1);
    return;
  }
  slide.stop = runSlide(duration, place);
}
