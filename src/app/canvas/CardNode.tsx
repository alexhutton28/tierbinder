'use client';

import Konva from 'konva';
import React from 'react';
import { Group, Image as KonvaImage, Rect, Text } from 'react-konva';
import { loadImage, type CardFace, type CardItem } from '../cards';
import { PETREL_100, PETREL_850 } from '../color';
import { wholeRect } from '../uploads';
import type { Point } from '../graphics/types';
import { easeOut, readDuration } from '../ui/motion';
import { TOUCH_SLOP, holdPress } from '../ui/pointer';
import { CardBackContext, loadBack } from './cardBack';
import { useStableHandlers } from './stableHandlers';
import { CARD_BORDER_WIDTH, CARD_CORNER_RADIUS, CARD_HEIGHT, CARD_WIDTH } from './size';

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

// A card's image is 600px wide and the board draws it far smaller; a canvas's default
// smoothing ("low") leaves it smeared and jagged. Set per draw, since Konva saves and
// restores the context around each shape and resizing a canvas resets it. `_sceneFunc` is
// Konva's own drawing for an image, not public API: check it still exists after a Konva
// upgrade.
function drawSmooth(context: Konva.Context, shape: Konva.Shape) {
  context.setAttr('imageSmoothingQuality', 'high');
  (shape as Konva.Image)._sceneFunc(context);
}

// Keyed by its image, so a replaced card starts over rather than keeping the old one's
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

  // A layout effect, so an image the board already has shows without a flash of the back
  React.useLayoutEffect(() => {
    let current = true;
    loadImage(face.image).then(
      (img) => current && setImage(img),
      () => current && setFailed(true)
    );
    return () => {
      current = false;
    };
  }, [face.image]);

  if (image && face.fit === 'whole') {
    // As large as fits in the card's box, centered; a top half shows what's in its half.
    // The box under it takes the card's presses where the image leaves it empty.
    const at = wholeRect(image, { width: CARD_WIDTH, height: CARD_HEIGHT });
    const shownHeight = Math.max(Math.min(at.y + at.height, height) - at.y, 0);
    return (
      <>
        <Rect y={y} width={CARD_WIDTH} height={height} fill="transparent" />
        {shownHeight > 0 && (
          <KonvaImage
            image={image}
            sceneFunc={drawSmooth}
            x={at.x}
            y={y + at.y}
            crop={{
              x: 0,
              y: 0,
              width: image.width,
              height: (shownHeight * image.height) / at.height,
            }}
            width={at.width}
            height={shownHeight}
          />
        )}
      </>
    );
  }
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
  if (!failed) return <Back y={y} height={height} half={half} />;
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

// The sheen's width, a share of the card's, as the results' is
const SHEEN_BAND = 0.6;

// Face down with a sheen sweeping over it while its image loads, as the search results are
// (.tierbinder-face-down). Exports wait for images, so it's never in one.
function Back({ y, height, half }: { y: number; height: number; half: boolean }) {
  const url = React.useContext(CardBackContext);
  const [back, setBack] = React.useState<HTMLImageElement | null>(null);
  const sheenRef = React.useRef<Konva.Rect>(null);
  const [look] = React.useState(() => {
    const style = getComputedStyle(document.body);
    return {
      base: style.getPropertyValue('--tb-skeleton').trim(),
      strength: parseFloat(style.getPropertyValue('--tb-card-back-strength')) / 100,
      sheen: style.getPropertyValue('--tb-card-sheen').trim(),
      sheenStrength: parseFloat(style.getPropertyValue('--tb-card-sheen-strength')) / 100,
    };
  });
  React.useEffect(() => {
    let current = true;
    loadBack(url).then(
      (image) => current && setBack(image),
      () => {}
    );
    return () => {
      current = false;
    };
  }, [url]);
  React.useEffect(() => {
    const rect = sheenRef.current;
    const cycle = readDuration('--tb-shimmer');
    if (!rect || !cycle || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const band = CARD_WIDTH * SHEEN_BAND;
    // Redraws whichever layer the card is in now: a dragged card moves to the editor's
    const animation = new Konva.Animation((frame) => {
      const x = -band + (((frame?.time ?? 0) % cycle) / cycle) * (CARD_WIDTH + band);
      rect.fillLinearGradientStartPoint({ x, y: 0 });
      rect.fillLinearGradientEndPoint({ x: x + band, y: 0 });
      rect.visible(true);
      rect.getLayer()?.batchDraw();
      return false;
    });
    animation.start();
    return () => {
      animation.stop();
    };
  }, []);
  return (
    <>
      <Rect
        y={y}
        width={CARD_WIDTH}
        height={height}
        cornerRadius={CARD_CORNER_RADIUS}
        fill={look.base}
      />
      {back && (
        <KonvaImage
          image={back}
          sceneFunc={drawSmooth}
          y={y}
          crop={{ x: 0, y: 0, width: back.width, height: half ? back.height / 2 : back.height }}
          width={CARD_WIDTH}
          height={height}
          opacity={look.strength}
        />
      )}
      <Rect
        ref={sheenRef}
        visible={false}
        y={y}
        width={CARD_WIDTH}
        height={height}
        cornerRadius={CARD_CORNER_RADIUS}
        opacity={look.sheenStrength}
        fillLinearGradientColorStops={[0, `${look.sheen}00`, 0.5, look.sheen, 1, `${look.sheen}00`]}
      />
    </>
  );
}

// A split card's top half alone would hide the bottom card
function showsTopHalf(item: CardItem, topHalf: boolean) {
  return topHalf && !item.split;
}

export function cardBox(item: CardItem, width = CARD_WIDTH, topHalf = false) {
  const height = (width * CARD_HEIGHT) / CARD_WIDTH;
  return { width, height: showsTopHalf(item, topHalf) ? height / 2 : height };
}

// A group at the bottom of the editor's layer, so a dragged card shows over both the board
// and the card tray, and under the selection outline. Konva doesn't redraw the layer a node
// leaves, so each move redraws it.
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
  dragFrom,
  hidden = false,
  draggable = true,
  raised = false,
}: {
  item: CardItem;
  x: number;
  y: number;
  width?: number;
  topHalf?: boolean;
  fontFamily: string;
  borderColor: string | null;
  dividerColor: string;
  onSelect: () => void;
  onDeselect?: () => void;
  // In the stage's on-screen pixels
  onMenu: (x: number, y: number) => void;
  // The top-left corner in design pixels, at the size it's laid out at, with its center
  // where the dragged card's was
  onDragEnd: (x: number, y: number) => void;
  // The width to show at while dragged with its center at `center`: design pixels from the
  // stage's corner, which is left of the board's when the board is centered over a wider
  // card tray, so only its `y` is the board's
  dragWidth?: (center: Point) => number;
  // Where it's shown as a drag starts, if not in its place (the card tray's, enlarged): its
  // corner on screen and its scale. It goes to the width `via` first, then to `dragWidth`.
  dragFrom?: () => { corner: Point; scale: number; via: number } | null;
  // Until it comes in from the sidebar (Editor's flyIn and riseInPool)
  hidden?: boolean;
  // Off where something else starts its drags: the one-row card tray on touch screens tells
  // a pan from a drag first, then calls startDrag
  draggable?: boolean;
  raised?: boolean;
}) {
  const nodeRef = React.useRef<Konva.Group>(null);
  // Its parent and place in it while it isn't dragged
  const home = React.useRef<{ parent: Konva.Container; zIndex: number } | null>(null);
  // Konva ends a drag as the card leaves the board: that drop is ignored, since it no
  // longer has a place to go back to
  const unmounting = React.useRef(false);
  React.useLayoutEffect(() => {
    // Mounted again: React mounts each component twice in development
    unmounting.current = false;
    return () => {
      unmounting.current = true;
    };
  }, []);
  // `offset` is the card's center from the pointer at full size: scaling it with the card
  // keeps the spot it was picked up by under the pointer
  const drag = React.useRef<{
    offset: Point;
    scale: number;
    target: number;
    // The width it goes to before `dragWidth` decides
    via: number | null;
    // `offset` in its place, which `via` brings it back to, so it drops where the pointer
    // is however big it was picked up
    home: Point;
    frame: number;
  } | null>(null);
  const half = showsTopHalf(item, topHalf);
  const height = half ? CARD_HEIGHT / 2 : CARD_HEIGHT;
  const scale = width / CARD_WIDTH;

  // In the stage's design pixels
  const dragCenter = (stage: Konva.Stage) => {
    const pointer = stage.getPointerPosition();
    if (!pointer || !drag.current) return null;
    const stageScale = stage.scaleX();
    return {
      x: pointer.x / stageScale + drag.current.offset.x * drag.current.scale,
      y: pointer.y / stageScale + drag.current.offset.y * drag.current.scale,
    };
  };

  // On-screen pixels
  const cornerAt = (stage: Konva.Stage, center: Point, cardScale: number) => ({
    x: (center.x - (CARD_WIDTH * cardScale) / 2) * stage.scaleX(),
    y: (center.y - (height * cardScale) / 2) * stage.scaleX(),
  });

  const resizeTo = (node: Konva.Node, width: number) => {
    const state = drag.current;
    const target = width / CARD_WIDTH;
    if (!state || target === state.target) return;
    state.target = target;
    cancelAnimationFrame(state.frame);
    const from = state.scale;
    const { via, home, offset } = state;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = readDuration('--duration-drop');
    let start: number | null = null;
    const step = (now: number) => {
      const stage = node.getStage();
      if (!stage || drag.current !== state) return;
      if (start === null) start = now;
      const t = reduce || !duration ? 1 : Math.min(1, (now - start) / duration);
      const eased = easeOut(t);
      state.scale = from + (target - from) * eased;
      if (via !== null) {
        state.offset = {
          x: offset.x + (home.x - offset.x) * eased,
          y: offset.y + (home.y - offset.y) * eased,
        };
      }
      const center = dragCenter(stage);
      if (!center) return;
      node.scale({ x: state.scale, y: state.scale });
      node.absolutePosition(cornerAt(stage, center, state.scale));
      // The selection outline follows this event
      node.fire('dragmove', {}, true);
      if (t < 1) state.frame = requestAnimationFrame(step);
      else if (state.via !== null) {
        state.via = null;
        // The pointer may be still
        if (dragWidth) resizeTo(node, dragWidth(center));
      }
    };
    state.frame = requestAnimationFrame(step);
  };

  const openMenu = (stage: Konva.Stage | null) => {
    const pointer = stage?.getPointerPosition();
    if (pointer) onMenu(pointer.x, pointer.y);
  };

  // Android also fires its own contextmenu for a long press, which is ignored once this one
  // has opened the menu
  const longPress = React.useRef<(() => void) | null>(null);
  const longPressed = React.useRef(false);
  const pressedSelected = React.useRef(false);
  const cancelLongPress = () => {
    longPress.current?.();
    longPress.current = null;
  };
  const startLongPress = (e: Konva.KonvaEventObject<PointerEvent>) => {
    cancelLongPress();
    longPressed.current = false;
    // A finger or pen drags after TOUCH_SLOP, so the wobble of a held finger doesn't start
    // a drag and cancel the long press
    const mouse = e.evt.pointerType === 'mouse';
    e.currentTarget.dragDistance(mouse ? Konva.dragDistance : TOUCH_SLOP);
    if (mouse) return;
    // Where this finger went down, not wherever another is later
    const at = e.target.getStage()?.getPointerPosition();
    longPress.current = holdPress(e.evt, () => {
      longPressed.current = true;
      onSelect();
      if (at) onMenu(at.x, at.y);
    });
  };
  React.useEffect(() => () => cancelLongPress(), []);

  // Stable, or react-konva unbinds and rebinds every listener on each re-render, as when
  // the board rescales every frame of a slide
  const on = useStableHandlers({
    // A split card's bottom half (the middle of a card) would otherwise have square corners
    clipFunc: (ctx: Konva.Context) =>
      Konva.Util.drawRoundedRectPath(ctx, CARD_WIDTH, height, CARD_CORNER_RADIUS),
    dragBoundFunc: (pos: Konva.Vector2d) => {
      const node = nodeRef.current;
      const stage = node?.getStage();
      const center = stage && dragCenter(stage);
      if (!node || !stage || !center || !drag.current) return pos;
      if (dragWidth) resizeTo(node, drag.current.via ?? dragWidth(center));
      return cornerAt(stage, center, drag.current.scale);
    },
    // A press selects at once, so the card can be dragged straight away. Konva doesn't fire
    // click or tap after a drag, so a second click deselects only when it wasn't one.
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
      // Android's own long press can come first: this one then doesn't open it again
      cancelLongPress();
      if (longPressed.current) return;
      onSelect();
      openMenu(e.target.getStage());
    },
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
      const place = node.getAbsolutePosition();
      const from = dragFrom?.();
      if (from) {
        node.scale({ x: from.scale, y: from.scale });
        node.absolutePosition(from.corner);
      }
      const startScale = from?.scale ?? scale;
      const pointer = stage?.getPointerPosition();
      if (!dragWidth || !stage || !pointer) return;
      const stageScale = stage.scaleX();
      const offsetFrom = (corner: Point, cardScale: number) => ({
        x: ((corner.x - pointer.x) / stageScale + (CARD_WIDTH * cardScale) / 2) / cardScale,
        y: ((corner.y - pointer.y) / stageScale + (height * cardScale) / 2) / cardScale,
      });
      const inPlace = offsetFrom(place, scale);
      drag.current = {
        offset: from ? offsetFrom(from.corner, from.scale) : inPlace,
        home: inPlace,
        scale: startScale,
        // None yet, so `via` always runs
        target: from ? 0 : startScale,
        via: from?.via ?? null,
        frame: 0,
      };
    },
    onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => {
      const node = e.target;
      const stage = node.getStage();
      // Let go before it's back to size: it drops as it would have been
      if (stage && drag.current && drag.current.via !== null) {
        drag.current.offset = drag.current.home;
        drag.current.scale = drag.current.via / CARD_WIDTH;
        const center = dragCenter(stage);
        if (center) {
          node.scale({ x: drag.current.scale, y: drag.current.scale });
          node.absolutePosition(cornerAt(stage, center, drag.current.scale));
        }
      }
      const dragScale = drag.current?.scale ?? scale;
      if (drag.current) cancelAnimationFrame(drag.current.frame);
      drag.current = null;
      // Back in its own layer before its spot is read in that layer's terms
      const back = home.current;
      home.current = null;
      if (back) {
        const corner = node.getAbsolutePosition();
        const dragLayer = node.getLayer();
        node.moveTo(back.parent);
        dragLayer?.batchDraw();
        // React may have reordered the layer while the card was out of it
        if (raised) node.moveToTop();
        else node.zIndex(Math.min(back.zIndex, back.parent.children.length - 1));
        node.absolutePosition(corner);
      }
      if (unmounting.current) return;
      const centerX = node.x() + (CARD_WIDTH * dragScale) / 2;
      const centerY = node.y() + (height * dragScale) / 2;
      onDragEnd(centerX - (CARD_WIDTH * scale) / 2, centerY - (height * scale) / 2);
      // Back to its laid-out spot; the new layout moves it if the drop changed it
      node.scale({ x: scale, y: scale });
      node.position({ x, y });
    },
  });

  return (
    <Group
      ref={nodeRef}
      name="card"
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
          {/* The bottom card's rounded top corners at the seam show the divider's color, not
          the board. It also takes the presses for both halves: Konva only counts a double
          click with both clicks on one shape. */}
          <Rect
            width={CARD_WIDTH}
            height={CARD_HEIGHT}
            fill={dividerColor}
            cornerRadius={CARD_CORNER_RADIUS}
          />
          <Group listening={false}>
            <Face
              key={`top ${item.image}`}
              fontFamily={fontFamily}
              face={item}
              height={CARD_HEIGHT / 2}
              half
            />
            <Face
              key={`bottom ${item.split.image}`}
              fontFamily={fontFamily}
              face={item.split}
              y={CARD_HEIGHT / 2}
              height={CARD_HEIGHT / 2}
              half
            />
          </Group>
          <Rect
            y={(CARD_HEIGHT - CARD_BORDER_WIDTH) / 2}
            width={CARD_WIDTH}
            height={CARD_BORDER_WIDTH}
            fill={dividerColor}
            listening={false}
          />
        </>
      ) : (
        <Face key={item.image} fontFamily={fontFamily} face={item} height={height} half={half} />
      )}
      {borderColor && (
        // Konva centers strokes on the path, so inset by half the width to keep it inside
        // the card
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
