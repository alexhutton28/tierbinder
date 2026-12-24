import type Konva from 'konva';
import { easeOut, readDuration } from '../ui/motion';

// How far below its spot a card starts, in on-screen pixels, so it's the same on a phone
const RISE = 8;
// ms from the first card leaving to the last, however many there are
const RISE_SPREAD = 150;
// The most each of the first frames moves it on (ms). Drawing a big pool the first time can
// take longer than the whole rise, which would then be over before any of it showed. Only
// those, so a slow device drops frames rather than playing it in slow motion.
const MAX_STEP = 34;
const CAPPED_FRAMES = 3;
// Without a frame for this long (ms: a hidden tab), the cards are put in place anyway
const STALLED = 1000;

// Fades cards in as they lift into place. Moves `offsetY`, not `y`, which React sets when the
// layout changes under it. `together`: all at once, rather than one after another. Returns a
// function that finishes it now.
export function riseIn(
  stage: Konva.Stage,
  ids: string[],
  { together, onDone }: { together: boolean; onDone: () => void }
) {
  const wanted = new Set(ids);
  const nodes = stage.find<Konva.Group>('.card').filter((node) => wanted.has(node.id()));
  const duration = readDuration('--duration-rise');
  const spread = together ? 0 : RISE_SPREAD;
  let elapsed = 0;
  let frames = 0;
  let last = performance.now();
  let frame = 0;
  let timer = 0;
  let done = false;

  const place = (at: number) =>
    nodes.forEach((node, i) => {
      const since = at - (i / nodes.length) * spread;
      const t = duration ? easeOut(Math.min(1, Math.max(0, since / duration))) : 1;
      node.opacity(t);
      node.offsetY((-RISE * (1 - t)) / (node.getAbsoluteScale().y || 1));
    });
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    place(Infinity);
    onDone();
  };
  const next = () => {
    frame = requestAnimationFrame(step);
    clearTimeout(timer);
    timer = window.setTimeout(finish, STALLED);
  };
  const step = (now: number) => {
    const since = Math.max(0, now - last);
    frames += 1;
    elapsed += frames <= CAPPED_FRAMES ? Math.min(MAX_STEP, since) : since;
    last = now;
    if (elapsed >= duration + spread) {
      finish();
      return;
    }
    place(elapsed);
    next();
  };
  place(0);
  next();
  return finish;
}
