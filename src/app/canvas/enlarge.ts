import Konva from 'konva';
import { PETREL_950 } from '../color';
import { outlineRings } from './outline';
import { easeOut, readDuration } from '../ui/motion';
import { CARD_CORNER_RADIUS, CARD_HEIGHT, CARD_WIDTH } from './size';

// Times full size
const ENLARGED = 2;
// ms the mouse rests on a card first, so crossing the tray to the board enlarges none. Once
// one is, the next follows at once.
const REST = 120;
// Design pixels, at full size
const SHADOW_BLUR = 8;
const SHADOW_OPACITY = 0.6;

type Spot = { x: number; y: number; scale: number };

// In the editor's layer: over the board, the tray and the selection outline
const GROUP = '.enlarged';

// Draws a copy of `card`, growing from the card's spot, its foot staying where it
// is. A copy, so the card keeps the presses, its place among the others and what React set.
// `picked`: with the selection outline around it, covering the card's own.
function enlarge(
  card: Konva.Group,
  home: Spot,
  group: Konva.Group,
  trayWidth: number,
  picked: boolean
) {
  // It may still be sliding
  let from: Spot = { x: card.x(), y: card.y(), scale: card.scaleX() };
  const width = CARD_WIDTH * ENLARGED;
  const centered = home.x + (CARD_WIDTH * home.scale - width) / 2;
  const to: Spot = {
    x: Math.max(0, Math.min(trayWidth - width, centered)),
    y: home.y + CARD_HEIGHT * (home.scale - ENLARGED),
    scale: ENLARGED,
  };
  const copy = new Konva.Group({ listening: false });
  copy.add(
    new Konva.Rect({
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      cornerRadius: CARD_CORNER_RADIUS,
      fill: PETREL_950,
      shadowColor: PETREL_950,
      shadowBlur: SHADOW_BLUR,
      shadowOpacity: SHADOW_OPACITY,
    }),
    // Not found as the card itself
    card.clone({ id: '', name: '', x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1, offsetY: 0 })
  );
  // As thick as on any card, once it's grown
  const outline = new Konva.Group({
    visible: picked,
    scaleX: 1 / ENLARGED,
    scaleY: 1 / ENLARGED,
  });
  const box = { x: 0, y: 0, width, height: CARD_HEIGHT * ENLARGED };
  outlineRings(box, group.getAbsoluteScale().x).forEach((ring) =>
    outline.add(new Konva.Rect(ring))
  );
  copy.add(outline);
  group.add(copy);

  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 0
    : readDuration('--duration-fade');
  let shown = 0;
  let frame = 0;
  const place = (t: number) => {
    shown = t;
    const scale = from.scale + (to.scale - from.scale) * t;
    copy.setAttrs({
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      scaleX: scale,
      scaleY: scale,
    });
  };
  const run = (target: 0 | 1, done?: () => void) => {
    cancelAnimationFrame(frame);
    const start = shown;
    const begun = performance.now();
    const step = (now: number) => {
      const t = duration ? Math.min(1, Math.max(0, (now - begun) / duration)) : 1;
      place(start + (target - start) * easeOut(t));
      if (t < 1) frame = requestAnimationFrame(step);
      else done?.();
    };
    step(begun);
  };
  place(0);
  run(1);
  return {
    shrink: (now: boolean) => {
      if (now) {
        cancelAnimationFrame(frame);
        copy.destroy();
      } else {
        from = home;
        run(0, () => copy.destroy());
      }
    },
    spot: () => ({ corner: copy.absolutePosition(), scale: copy.scaleX() }),
    pick: (is: boolean) => outline.visible(is),
  };
}

// The card the mouse is on, enlarged
export function newEnlarger() {
  let id: string | null = null;
  let timer = 0;
  let pickedId: string | null = null;
  let enlarged: ReturnType<typeof enlarge> | null = null;
  const leave = (now = false) => {
    clearTimeout(timer);
    id = null;
    enlarged?.shrink(now);
    enlarged = null;
  };
  const enter = (card: Konva.Group, home: Spot, trayWidth: number) => {
    if (card.id() === id) return;
    const next = enlarged !== null;
    leave();
    id = card.id();
    const grow = () => {
      // Not a placeholder: the copy wouldn't change once the image loads
      const group = card.getStage()?.findOne<Konva.Group>(GROUP);
      // The name of a card with no image is worth reading too
      if (!group || !(card.findOne('Image') || card.findOne('Text'))) {
        // So the next move tries again
        id = null;
        return;
      }
      enlarged = enlarge(card, home, group, trayWidth, card.id() === pickedId);
    };
    if (next) grow();
    else timer = window.setTimeout(grow, REST);
  };
  // Puts it away for the card itself to be dragged from there
  const take = () => {
    const spot = enlarged?.spot() ?? null;
    leave(true);
    return spot;
  };
  const pick = (picked: string | null) => {
    pickedId = picked;
    enlarged?.pick(id === picked);
  };
  return { enter, leave, take, pick };
}
