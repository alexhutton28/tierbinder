'use client';

import Konva from 'konva';
import React from 'react';
import { Group, Image as KonvaImage, Rect, Text } from 'react-konva';
import { loadImage, type CardFace, type CardItem } from '../cards';
import { PETREL_100, PETREL_850 } from '../color';
import type { Point } from '../graphics/types';
import { readDuration } from '../ui/motion';
import { LONG_PRESS, TOUCH_SLOP } from '../ui/pointer';
import { useStableHandlers } from './stableHandlers';
import { CARD_BORDER_WIDTH, CARD_CORNER_RADIUS, CARD_HEIGHT, CARD_WIDTH } from './size';

// A card on the board, shared by every graphic: its image (or both halves of a split
// card), clipped to the card's rounded corners, draggable, with the card menu on click.

// Crop for drawing an image at the card's shape without stretching it
function coverCrop(img: HTMLImageElement) {
  const target = CARD_WIDTH / CARD_HEIGHT;
  const ratio = img.width / img.height;
  if (ratio > target) {
    const width = img.height * target;
    return { x: (img.width - width) / 2, y: 0, width, height: img.height };
  }
  const height = img.width / target;
  return { x: 0, y: (img.height - height) / 2, width: img.width, height };
}

// Draws a card image with the browser's best downscaling. A card's image is 600px wide and
// the board draws it far smaller; a canvas's default smoothing ("low") shrinks it with
// cheap filtering that leaves it smeared and jagged. Set per draw, since Konva saves and
// restores the context around each shape and resizing a canvas resets it. `_sceneFunc`
// is Konva's own drawing for an image, not public API: check it still exists after a
// Konva upgrade.
function drawSmooth(context: Konva.Context, shape: Konva.Shape) {
  context.setAttr('imageSmoothingQuality', 'high');
  (shape as Konva.Image)._sceneFunc(context);
}

// One card image (or a placeholder while it loads), drawn into a box at (0, y). A half
// shows the top half of the card.
function Face({
  face,
  y = 0,
  height,
  half = false,
  fontFamily,
}: {
  face: CardFace;
  y?: number;
  height: number;
  half?: boolean;
  fontFamily: string;
}) {
  const [image, setImage] = React.useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let current = true;
    loadImage(face.image).then(
      (img) => current && setImage(img),
      () => current && setFailed(true)
    );
    return () => {
      current = false;
    };
  }, [face.image]);

  if (image) {
    const crop = coverCrop(image);
    return (
      <KonvaImage
        image={image}
        sceneFunc={drawSmooth}
        y={y}
        crop={half ? { ...crop, height: crop.height / 2 } : crop}
        width={CARD_WIDTH}
        height={height}
      />
    );
  }
  if (!failed) return <Shimmer y={y} height={height} />;
  return (
    <>
      <Rect y={y} width={CARD_WIDTH} height={height} fill={PETREL_850} cornerRadius={6} />
      <Text
        text={`${face.name}\n(no image)`}
        y={y}
        width={CARD_WIDTH}
        height={height}
        padding={6}
        align="center"
        verticalAlign="middle"
        fontFamily={fontFamily}
        fontStyle="900"
        fontSize={12}
        fill={PETREL_100}
      />
    </>
  );
}

// A card image still loading: the search results' placeholder (Editor.module.css), a dark
// card shape with a lighter band sweeping across it, left to right, once every
// --tb-shimmer, in the page's --tb-skeleton colors; under reduced motion a still dark card,
// as the results' is. Exports wait for images, so it's never in one.
const SHIMMER_BAND = 0.6; // the band's width, a share of the card's, as the results' is
function Shimmer({ y, height }: { y: number; height: number }) {
  const ref = React.useRef<Konva.Rect>(null);
  const [colors] = React.useState(() => {
    const style = getComputedStyle(document.body);
    return {
      base: style.getPropertyValue('--tb-skeleton').trim(),
      shine: style.getPropertyValue('--tb-skeleton-shine').trim(),
    };
  });
  // The band's left edge, from just off the card's left to just off its right
  const placeBand = (rect: Konva.Rect, share: number) => {
    const band = CARD_WIDTH * SHIMMER_BAND;
    const x = -band + share * (CARD_WIDTH + band);
    rect.fillLinearGradientStartPoint({ x, y: 0 });
    rect.fillLinearGradientEndPoint({ x: x + band, y: 0 });
  };
  React.useEffect(() => {
    const rect = ref.current;
    if (!rect) return;
    placeBand(rect, -1);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cycle = readDuration('--tb-shimmer');
    if (!cycle) return;
    // Redraws whichever layer the card is in now: a dragged card moves to the editor's
    const animation = new Konva.Animation((frame) => {
      placeBand(rect, ((frame?.time ?? 0) % cycle) / cycle);
      rect.getLayer()?.batchDraw();
      return false;
    });
    animation.start();
    return () => {
      animation.stop();
    };
  }, []);
  return (
    <Rect
      ref={ref}
      y={y}
      width={CARD_WIDTH}
      height={height}
      cornerRadius={CARD_CORNER_RADIUS}
      fillLinearGradientColorStops={[0, colors.base, 0.5, colors.shine, 1, colors.base]}
    />
  );
}

// Whether a card shows only its top half: split cards always show both halves (their
// top half would hide the bottom card)
function showsTopHalf(item: CardItem, topHalf: boolean) {
  return topHalf && !item.split;
}

// The box a card takes on the board at a width, whole or top half only
export function cardBox(item: CardItem, width = CARD_WIDTH, topHalf = false) {
  const height = (width * CARD_HEIGHT) / CARD_WIDTH;
  return { width, height: showsTopHalf(item, topHalf) ? height / 2 : height };
}

// How long a dragged card takes to grow or shrink to the size where it's over (the
// board's, or the card tray's): --duration-drop, read from the page, easing out
function resizeDuration() {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--duration-drop');
  return parseFloat(value) * (value.trim().endsWith('ms') ? 1 : 1000) || 0;
}
const easeOut = (t: number) => 1 - (1 - t) ** 3;

// Where the card being dragged is drawn (a group named `drag` at the bottom of the editor's
// layer): above the board and the card tray, so a card dragged between them shows over
// both, and below the selection outline. The card goes back to its own layer when it's
// dropped. Konva doesn't redraw the layer a node leaves, so each move redraws it.
const DRAG_GROUP = '.drag';

// Named `card`, so the board can tell clicks on cards from clicks on what's behind them.
// Drawn at the design size (100×140) and scaled to `width`, so borders and corners scale
// with it.
export default function CardNode({
  item,
  x,
  y,
  width = CARD_WIDTH,
  topHalf = false,
  fontFamily,
  borderColor,
  dividerColor,
  onSelect,
  onDeselect,
  onMenu,
  onDragEnd,
  dragWidth,
  hidden = false,
  draggable = true,
  raised = false,
}: {
  item: CardItem;
  x: number;
  y: number;
  width?: number;
  // Show only the card's top half (not for split cards)
  topHalf?: boolean;
  // For a card with no image yet
  fontFamily: string;
  // Inside stroke, or none
  borderColor: string | null;
  // A split card's divider and backing
  dividerColor: string;
  onSelect: () => void;
  // A second click or tap on it while it's selected (`raised`)
  onDeselect?: () => void;
  // x, y are in the stage's on-screen pixels
  onMenu: (x: number, y: number) => void;
  // Where the card was dropped: its top-left corner, in design pixels, at the size it's
  // laid out at, with its center where the dragged card's was
  onDragEnd: (x: number, y: number) => void;
  // The width to show at while dragged with its center at `center` (design pixels from
  // the stage's corner, which is left of the board's when the board is centered over a
  // wider card tray: only its `y` is the board's): the card grows or shrinks to it, keeping the spot it was picked up by under
  // the pointer. Without it, it keeps its size.
  dragWidth?: (center: Point) => number;
  // Not drawn yet, while a copy of it flies in from the sidebar (Editor's flyIn)
  hidden?: boolean;
  // Off where something else starts its drags (the one-row card tray on touch screens,
  // which tells a pan from a drag first and then calls startDrag)
  draggable?: boolean;
  // Drawn over the others (the selected card: selectedLast), where its drop puts it back
  raised?: boolean;
}) {
  // Where the card is drawn while it isn't dragged: its parent and place in it
  const home = React.useRef<{ parent: Konva.Container; zIndex: number } | null>(null);
  // Set as the card leaves the board (removed, or the card tray hidden), when Konva ends
  // its drag: that drop is ignored, since it no longer has a place to go back to
  const unmounting = React.useRef(false);
  React.useLayoutEffect(() => {
    // Mounted (again, in development, where React mounts each component twice)
    unmounting.current = false;
    return () => {
      unmounting.current = true;
    };
  }, []);
  // While dragged with dragWidth: the card's center from the pointer at full size (scaled
  // with the card, so it grows and shrinks around the pointer, the spot it was picked up by
  // staying under it), its scale, and the resize under way
  const drag = React.useRef<{
    offset: Point;
    scale: number;
    target: number;
    frame: number;
  } | null>(null);
  const half = showsTopHalf(item, topHalf);
  // Visible height at design size
  const height = half ? CARD_HEIGHT / 2 : CARD_HEIGHT;
  const scale = width / CARD_WIDTH;

  // The dragged card's center, in the stage's design pixels
  const dragCenter = (stage: Konva.Stage) => {
    const pointer = stage.getPointerPosition();
    if (!pointer || !drag.current) return null;
    const stageScale = stage.scaleX();
    return {
      x: pointer.x / stageScale + drag.current.offset.x * drag.current.scale,
      y: pointer.y / stageScale + drag.current.offset.y * drag.current.scale,
    };
  };

  // The top-left corner (on screen) that puts a card at `cardScale` around `center`
  const cornerAt = (stage: Konva.Stage, center: Point, cardScale: number) => ({
    x: (center.x - (CARD_WIDTH * cardScale) / 2) * stage.scaleX(),
    y: (center.y - (height * cardScale) / 2) * stage.scaleX(),
  });

  // Grows or shrinks the dragged card to the width for where it is, easing out
  const resizeTo = (node: Konva.Node, width: number) => {
    const state = drag.current;
    const target = width / CARD_WIDTH;
    if (!state || target === state.target) return;
    state.target = target;
    cancelAnimationFrame(state.frame);
    const from = state.scale;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = resizeDuration();
    const start = performance.now();
    const step = (now: number) => {
      const stage = node.getStage();
      if (!stage || drag.current !== state) return;
      const t = reduce || !duration ? 1 : Math.min(1, (now - start) / duration);
      state.scale = from + (target - from) * easeOut(t);
      // (its center at the new scale, so the card grows around the pointer)
      const center = dragCenter(stage);
      if (!center) return;
      node.scale({ x: state.scale, y: state.scale });
      node.absolutePosition(cornerAt(stage, center, state.scale));
      // Moves the selection outline with it, as dragging does
      node.fire('dragmove', {}, true);
      if (t < 1) state.frame = requestAnimationFrame(step);
    };
    state.frame = requestAnimationFrame(step);
  };

  const openMenu = (stage: Konva.Stage | null) => {
    const pointer = stage?.getPointerPosition();
    if (pointer) onMenu(pointer.x, pointer.y);
  };

  // A touch (or pen) held LONG_PRESS without moving past TOUCH_SLOP opens the menu, as a right-click
  // does; moving, lifting or the card starting to drag cancels it. Android also fires its
  // own contextmenu for a long press, which is ignored once this one has opened the menu.
  const longPress = React.useRef<{ timer: number; stop: () => void } | null>(null);
  const longPressed = React.useRef(false);
  // Whether the card was already selected when the mouse went down on it
  const pressedSelected = React.useRef(false);
  const cancelLongPress = () => {
    longPress.current?.stop();
    longPress.current = null;
  };
  const startLongPress = (e: Konva.KonvaEventObject<PointerEvent>) => {
    cancelLongPress();
    longPressed.current = false;
    // A mouse drags after Konva's few pixels; a finger or pen after TOUCH_SLOP, so the
    // wobble of a held finger doesn't start a drag and cancel the long press
    const mouse = e.evt.pointerType === 'mouse';
    e.currentTarget.dragDistance(mouse ? Konva.dragDistance : TOUCH_SLOP);
    // (a finger or a pen; a mouse has its right button)
    if (mouse) return;
    const { pointerId, clientX, clientY } = e.evt;
    // Where the menu opens: where this finger went down, not wherever another is later
    const at = e.target.getStage()?.getPointerPosition();
    const move = (ev: PointerEvent) => {
      if (
        ev.pointerId === pointerId &&
        Math.hypot(ev.clientX - clientX, ev.clientY - clientY) > TOUCH_SLOP
      )
        cancelLongPress();
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId === pointerId) cancelLongPress();
    };
    const timer = window.setTimeout(() => {
      cancelLongPress();
      longPressed.current = true;
      onSelect();
      if (at) onMenu(at.x, at.y);
    }, LONG_PRESS);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    longPress.current = {
      timer,
      stop: () => {
        clearTimeout(timer);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
      },
    };
  };
  React.useEffect(() => () => cancelLongPress(), []);

  // Given to Konva once (useStableHandlers): a re-render, as when the board rescales every
  // frame of a slide, then doesn't make react-konva unbind and rebind every listener
  const on = useStableHandlers({
    // Rounded like the card images; a split card's bottom half (the middle of a card)
    // would otherwise have square corners
    clipFunc: (ctx: Konva.Context) =>
      Konva.Util.drawRoundedRectPath(ctx, CARD_WIDTH, height, CARD_CORNER_RADIUS),
    // Keeps the spot a resizing card was picked up by under the pointer
    dragBoundFunc: function (this: Konva.Node, pos: Konva.Vector2d) {
      const stage = this.getStage();
      const center = stage && dragCenter(stage);
      if (!stage || !center || !drag.current) return pos;
      if (dragWidth) resizeTo(this, dragWidth(center));
      return cornerAt(stage, center, drag.current.scale);
    },
    // A click or tap selects the card; its menu opens on a right-click (in place of the
    // browser's) or a long press, so selecting a card to move or delete it doesn't. A press
    // selects at once, so the card can be dragged straight away; a second click or tap on
    // the selected card deselects it once it's over without a drag (Konva doesn't fire
    // click or tap after one), and not the tap that ends a long press
    onMouseDown: () => {
      pressedSelected.current = raised;
      if (!raised) onSelect();
    },
    onClick: (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (e.evt.button === 0 && pressedSelected.current) onDeselect?.();
      pressedSelected.current = false;
    },
    onTap: () => {
      if (longPressed.current) return;
      if (raised) onDeselect?.();
      else onSelect();
    },
    onPointerDown: startLongPress,
    onContextMenu: (e: Konva.KonvaEventObject<PointerEvent>) => {
      e.evt.preventDefault();
      // (Android's own long press can come first: this one then doesn't open it again)
      cancelLongPress();
      if (longPressed.current) return;
      onSelect();
      openMenu(e.target.getStage());
    },
    // Above everything while dragging, then back in order (later cards overlap earlier)
    onDragStart: (e: Konva.KonvaEventObject<DragEvent>) => {
      cancelLongPress();
      const node = e.target;
      const stage = node.getStage();
      const parent = node.getParent();
      const dragGroup = stage?.findOne<Konva.Group>(DRAG_GROUP);
      if (parent && dragGroup) {
        home.current = { parent, zIndex: node.zIndex() };
        const corner = node.getAbsolutePosition();
        node.moveTo(dragGroup);
        node.absolutePosition(corner);
        parent.getLayer()?.batchDraw();
      }
      const pointer = stage?.getPointerPosition();
      if (!dragWidth || !stage || !pointer) return;
      const corner = node.getAbsolutePosition();
      const stageScale = stage.scaleX();
      drag.current = {
        offset: {
          x: ((corner.x - pointer.x) / stageScale + (CARD_WIDTH * scale) / 2) / scale,
          y: ((corner.y - pointer.y) / stageScale + (height * scale) / 2) / scale,
        },
        scale,
        target: scale,
        frame: 0,
      };
    },
    onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => {
      const node = e.target;
      const dragScale = drag.current?.scale ?? scale;
      if (drag.current) cancelAnimationFrame(drag.current.frame);
      drag.current = null;
      // Back in its own layer, where it was, before its spot is read in that layer's terms
      const back = home.current;
      home.current = null;
      if (back) {
        const corner = node.getAbsolutePosition();
        const dragLayer = node.getLayer();
        node.moveTo(back.parent);
        dragLayer?.batchDraw();
        // On top again if it's raised, even if the drawing order changed during the drag
        // (React reordering the layer while the card was out of it)
        if (raised) node.moveToTop();
        else node.zIndex(Math.min(back.zIndex, back.parent.children.length - 1));
        node.absolutePosition(corner);
      }
      if (unmounting.current) return;
      // Reported at its laid-out size around the dragged card's center
      const centerX = node.x() + (CARD_WIDTH * dragScale) / 2;
      const centerY = node.y() + (height * dragScale) / 2;
      onDragEnd(centerX - (CARD_WIDTH * scale) / 2, centerY - (height * scale) / 2);
      // Back to its laid-out spot and size; the new layout moves it if the drop changed it
      node.scale({ x: scale, y: scale });
      node.position({ x, y });
    },
  });

  return (
    <Group
      name="card"
      // Lets the editor tell which card is being dragged (to move its selection outline)
      id={item.id}
      x={x}
      y={y}
      visible={!hidden}
      scaleX={scale}
      scaleY={scale}
      draggable={draggable}
      {...on}
    >
      {item.split ? (
        <>
          {/* Behind the halves, so the bottom card's rounded top corners at the seam
              show the divider's color, not the board */}
          <Rect
            width={CARD_WIDTH}
            height={CARD_HEIGHT}
            fill={dividerColor}
            cornerRadius={CARD_CORNER_RADIUS}
          />
          <Face fontFamily={fontFamily} face={item} height={CARD_HEIGHT / 2} half />
          <Face
            fontFamily={fontFamily}
            face={item.split}
            y={CARD_HEIGHT / 2}
            height={CARD_HEIGHT / 2}
            half
          />
          <Rect
            y={(CARD_HEIGHT - CARD_BORDER_WIDTH) / 2}
            width={CARD_WIDTH}
            height={CARD_BORDER_WIDTH}
            fill={dividerColor}
            listening={false}
          />
        </>
      ) : (
        <Face fontFamily={fontFamily} face={item} height={height} half={half} />
      )}
      {borderColor && (
        // Konva centers strokes on the path, so the path is inset by half the width
        // to keep the whole stroke inside the card
        <Rect
          x={CARD_BORDER_WIDTH / 2}
          y={CARD_BORDER_WIDTH / 2}
          width={CARD_WIDTH - CARD_BORDER_WIDTH}
          height={height - CARD_BORDER_WIDTH}
          cornerRadius={CARD_CORNER_RADIUS - CARD_BORDER_WIDTH / 2}
          stroke={borderColor}
          strokeWidth={CARD_BORDER_WIDTH}
          listening={false}
        />
      )}
    </Group>
  );
}
