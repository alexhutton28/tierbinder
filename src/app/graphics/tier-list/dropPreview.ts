import type Konva from 'konva';
import React from 'react';
import { CARD_HEIGHT, CARD_WIDTH, BOARD_HEIGHT } from '../../canvas/size';
import { runSlide } from '../../canvas/slide';
import { EMPTY_SLOT_OPACITY } from '../../color';
import { readDuration } from '../../ui/motion';
import type { Point } from '../types';
import {
  barelyMoved,
  heldTarget,
  layoutAround,
  layoutCards,
  spotOf,
  type TierList,
  type TierSpot,
} from './model';

type Spots = Map<string, Point>;
type Slot = Point & { opacity: number };

const spotsOf = (cards: { item: { id: string }; x: number; y: number }[]): Spots =>
  new Map(cards.map(({ item, x, y }) => [item.id, { x, y }]));

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Moves the cards' nodes itself, since a drag's every change would otherwise render the board.
// React only sets a node's place when its layout changes, which `settle` follows.
function newPreview() {
  let layer: Konva.Layer | null = null;
  let slotNode: Konva.Rect | null = null;
  // Where the cards and the slot are now, mid-slide or not
  let shown: Spots = new Map();
  let slot: Slot = { x: 0, y: 0, opacity: 0 };
  let stop = () => {};
  // The dragged card, its center, and the place shown for it: null over the card tray, and
  // undefined until it's worked out. `left`: it has been away from its own place.
  let held: {
    card: Konva.Node;
    center: Point;
    spot: TierSpot | null | undefined;
    left: boolean;
  } | null = null;
  // The last card let go, for the change to the board that follows
  let dropped: { id: string; corner: Point; at: number } | null = null;

  const slideTo = (spots: Spots, nextSlot: Point | null, animate: boolean) => {
    stop();
    stop = () => {};
    if (!layer || !slotNode) return;
    const nodes = new Map(
      layer.getChildren((node) => node.hasName('card')).map((node) => [node.id(), node])
    );
    const from = shown;
    const slotFrom = slot;
    // It fades in where it is in another tier, rather than crossing the board
    const sameTier = !!nextSlot && slotFrom.opacity > 0 && slotFrom.y === nextSlot.y;
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 0
      : readDuration('--duration-drop');
    const fade = duration ? readDuration('--duration-fade') / duration : 0;
    shown = new Map(spots);
    const place = (t: number, time: number) => {
      spots.forEach((to, id) => {
        const start = from.get(id) ?? to;
        const spot = { x: mix(start.x, to.x, t), y: mix(start.y, to.y, t) };
        shown.set(id, spot);
        const node = nodes.get(id);
        // A dragged card is in the editor's layer, following the pointer
        if (!node || node.getParent() !== layer || (node.x() === spot.x && node.y() === spot.y))
          return;
        node.position(spot);
        // The selection outline follows this event
        node.fire('dragmove', {}, true);
      });
      const faded = fade ? Math.min(1, time / fade) : 1;
      const at = nextSlot ?? slotFrom;
      slot = {
        x: sameTier ? mix(slotFrom.x, at.x, t) : at.x,
        y: at.y,
        opacity: mix(
          sameTier || !nextSlot ? slotFrom.opacity : 0,
          nextSlot ? EMPTY_SLOT_OPACITY : 0,
          faded
        ),
      };
      slotNode?.setAttrs(slot);
    };
    if (animate && duration) stop = runSlide(duration, place);
    else place(1, 1);
  };

  return {
    attach(to: Konva.Layer, slotRect: Konva.Rect) {
      layer = to;
      slotNode = slotRect;
    },
    detach() {
      stop();
      layer = null;
      slotNode = null;
    },
    move(list: TierList, card: Konva.Node) {
      // One card at a time: another finger's follows it without the others parting
      if (!layer || (held && held.card !== card && held.card.isDragging())) return;
      const center = layer
        .getAbsoluteTransform()
        .copy()
        .invert()
        .point(card.getAbsoluteTransform().point({ x: CARD_WIDTH / 2, y: CARD_HEIGHT / 2 }));
      const overTray = center.y > BOARD_HEIGHT && !!layer.getStage()?.findOne('.tray');
      const last = held?.card === card ? held : null;
      const left = last?.left || !barelyMoved(list, card.id(), center.x, center.y);
      let spot = left ? heldTarget(list, card.id(), center.x, center.y) : spotOf(list, card.id());
      if (overTray) spot = null;
      held = { card, center, spot, left };
      if (
        last?.spot !== undefined &&
        last?.spot?.tierIndex === spot?.tierIndex &&
        last?.spot?.index === spot?.index
      )
        return;
      const { cards, slot: nextSlot } = layoutAround(list, card.id(), spot);
      slideTo(spotsOf(cards), nextSlot, true);
    },
    // Where the card is dropped: the place that was shown for it
    spotFor: (id: string) => (held?.card.id() === id ? (held.spot ?? null) : null),
    // After the card's own dragend, which put it back where it was laid out
    end(list: TierList, card: Konva.Node, width: number) {
      if (held?.card !== card) return;
      const { center } = held;
      const id = card.id();
      held = null;
      const corner = {
        x: center.x - width / 2,
        y: center.y - (width * CARD_HEIGHT) / CARD_WIDTH / 2,
      };
      dropped = { id, corner, at: performance.now() };
      const spots = spotsOf(layoutCards(list));
      if (spots.has(id)) shown.set(id, corner);
      slideTo(spots, null, true);
    },
    // The board changed. Only a drop slides: the rest (undo, a style) shows at once.
    settle(list: TierList) {
      const spots = spotsOf(layoutCards(list));
      const recent =
        dropped && performance.now() - dropped.at < readDuration('--duration-drop')
          ? dropped
          : null;
      // From the card tray, it's new to the board
      if (recent && spots.has(recent.id) && !shown.has(recent.id)) {
        shown.set(recent.id, recent.corner);
      }
      if (held) held.spot = undefined;
      slideTo(spots, null, !!recent);
    },
  };
}

// While a card is dragged over the board, the others part where it would go, around a faint
// slot, and when it's let go it glides into place. Returns the place shown for a card.
export function useDropPreview(
  list: TierList,
  cardWidth: number,
  layerRef: React.RefObject<Konva.Layer | null>,
  slotRef: React.RefObject<Konva.Rect | null>
) {
  const [preview] = React.useState(newPreview);
  const onMove = React.useEffectEvent((card: Konva.Node) => preview.move(list, card));
  const onEnd = React.useEffectEvent((card: Konva.Node) => preview.end(list, card, cardWidth));
  React.useLayoutEffect(() => {
    const stage = layerRef.current?.getStage();
    if (!stage || !layerRef.current || !slotRef.current) return;
    preview.attach(layerRef.current, slotRef.current);
    // On the stage, since a dragged card is in the editor's layer, and may be the card tray's
    stage.on('dragmove.dropPreview', (e) => {
      if (e.target.hasName('card') && e.target.isDragging()) onMove(e.target);
    });
    stage.on('dragend.dropPreview', (e) => {
      if (e.target.hasName('card')) onEnd(e.target);
    });
    return () => {
      stage.off('.dropPreview');
      preview.detach();
    };
  }, [preview, layerRef, slotRef]);
  React.useLayoutEffect(() => preview.settle(list), [preview, list]);
  return preview.spotFor;
}
