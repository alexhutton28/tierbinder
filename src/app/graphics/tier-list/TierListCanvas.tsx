'use client';

import Konva from 'konva';
import React from 'react';
import { Group, Layer, Rect, Text } from 'react-konva';
import CardNode from '../../canvas/CardNode';
import {
  PETREL_50,
  PETREL_100,
  PETREL_700,
  PETREL_850,
  PETREL_950,
  STORM_300,
  inkOn,
} from '../../color';
import { readDuration } from '../../ui/motion';
import {
  BOARD_HEIGHT,
  CARD_CORNER_RADIUS,
  CARD_HEIGHT,
  CARD_WIDTH,
  boardWidth,
} from '../../canvas/size';
import { textWidth } from '../../canvas/textWidth';
import { selectedLast, type CanvasProps } from '../types';
import { useDropPreview } from './dropPreview';
import {
  CARDS_PADDING,
  LABEL_WIDTHS,
  LABEL_WIDTH_NAMES,
  SEPARATOR_WIDTH,
  heldTarget,
  layoutCards,
  moveCard,
  nearestLabelWidth,
  tierAt,
  tierCardWidth,
  tierHeight,
  type TierList,
} from './model';

export default React.memo(function TierListCanvas({
  graphic: list,
  fontFamily,
  interfaceFont,
  scale,
  onChange,
  onSelect,
  onCardMenu,
  onCardDrop,
  cardDragWidth,
  arriving,
  onPickTarget,
  onEditSetting,
  onFindCards,
  selectedId,
}: CanvasProps<TierList>) {
  const placements = layoutCards(list);
  const rowHeight = tierHeight(list);
  const width = boardWidth(list.shape);
  const cardWidth = tierCardWidth(list.tiers.length);
  const layerRef = React.useRef<Konva.Layer>(null);
  const slotRef = React.useRef<Konva.Rect>(null);
  const shownSpot = useDropPreview(list, cardWidth, layerRef, slotRef);

  // Clicks on a card are the card's own
  const pickTier = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const stage = e.target.getStage();
    const pointer = stage?.getPointerPosition();
    if (!pointer || e.target.findAncestor('.card')) return;
    onPickTarget(tierAt(list, pointer.y / stage!.scaleY()), e.target.hasName('background'));
  };

  return (
    <>
      <Layer
        ref={layerRef}
        onClick={(e) => {
          if (e.evt.button === 0) pickTier(e);
        }}
        onTap={pickTier}
        // The first click or tap picked the tier. A label's double click is its own (onEdit).
        onDblClick={(e) => {
          if (e.evt.button === 0 && e.target.hasName('background')) onFindCards();
        }}
        onDblTap={(e) => {
          if (e.target.hasName('background')) onFindCards();
        }}
      >
        <Rect name="background" width={width} height={BOARD_HEIGHT} fill={list.background} />
        {list.tiers.map((tier, i) => (
          <TierLabel
            key={tier.id}
            name={tier.name}
            color={tier.color}
            y={i * rowHeight}
            width={list.labelWidth}
            height={rowHeight}
            fontFamily={fontFamily}
            onEdit={() => onEditSetting(`tier:${i}`)}
          />
        ))}
        {list.tiers.slice(1).map((tier, i) => (
          <Rect
            key={tier.id}
            y={(i + 1) * rowHeight - SEPARATOR_WIDTH / 2}
            width={width}
            height={SEPARATOR_WIDTH}
            fill={list.border}
            listening={false}
          />
        ))}
        {/* Where a dragged card would go (useDropPreview places and shows it). Under the cards,
        and hidden while exporting by its name. */}
        <Rect
          ref={slotRef}
          name="editor"
          width={cardWidth}
          height={(cardWidth * CARD_HEIGHT) / CARD_WIDTH}
          cornerRadius={(CARD_CORNER_RADIUS * cardWidth) / CARD_WIDTH}
          fill={inkOn(list.background)}
          opacity={0}
          listening={false}
        />
        {selectedLast(placements, selectedId).map(({ item, targetIndex, x, y, width, height }) => (
          <CardNode
            key={item.id}
            item={item}
            x={x}
            y={y}
            width={width}
            fontFamily={fontFamily}
            borderColor={
              list.tierCardBorders ? list.tiers[targetIndex].color : item.split ? list.border : null
            }
            dividerColor={list.tierCardBorders ? list.tiers[targetIndex].color : list.border}
            onSelect={() => onSelect(item.id)}
            onDeselect={() => onSelect(null)}
            onMenu={(menuX, menuY) => onCardMenu(item.id, menuX, menuY)}
            dragWidth={cardDragWidth}
            hidden={arriving.has(item.id)}
            raised={item.id === selectedId}
            onDragEnd={(cardX, cardY) => {
              if (onCardDrop(item.id, cardX, cardY)) return;
              const target =
                shownSpot(item.id) ??
                heldTarget(list, item.id, cardX + width / 2, cardY + height / 2);
              onChange(moveCard(list, item.id, target.tierIndex, target.index));
            }}
          />
        ))}
      </Layer>
      <LabelEdge
        list={list}
        height={list.tiers.length * rowHeight}
        scale={scale}
        font={interfaceFont}
        onChange={onChange}
      />
    </>
  );
});

// On-screen pixels, the sidebar's resize handle's. The strip never reaches past the gap
// before the cards (CARDS_PADDING), so it doesn't cover them.
function handleSizes() {
  const style = getComputedStyle(document.body);
  const size = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
  return {
    hit: size('--tb-handle-hit'),
    line: size('--tb-handle-line'),
    delay: readDuration('--tb-handle-hover-delay'),
  };
}
// Chosen by eye (see Exceptions in the design system)
const EDGE_GLOW = 8;
const EDGE_GLOW_OPACITY = 0.6;
// On-screen pixels: the ticks marking the widths it snaps to while it's dragged
const TICK_LENGTH = 8;
const TICK_FAINT = 0.45;
// On-screen pixels: text-caption in a popup box, past the handle's strip
const NAME_SIZE = 12;
const NAME_LINE_HEIGHT = 16;
const NAME_PADDING = { x: 8, y: 4 };
const NAME_GAP = 8;
const NAME_LINE = 1;
const NAME_RADIUS = 4;
const NAME_SHADOW = { y: 8, blur: 24, opacity: 0.45 };

// In an editor-only layer, so exports leave it out, and only where there's a mouse or pen
// (any-pointer: fine), so it never takes taps on touch screens: they, keyboards and screen
// readers use Customize's Label Width
function LabelEdge(props: {
  list: TierList;
  height: number;
  scale: number;
  font: string;
  onChange: (list: TierList) => void;
}) {
  const [fine] = React.useState(() => window.matchMedia('(any-pointer: fine)').matches);
  return fine ? <LabelEdgeLayer {...props} /> : null;
}

function LabelEdgeLayer({
  list,
  height,
  scale,
  font,
  onChange,
}: {
  list: TierList;
  height: number;
  scale: number;
  font: string;
  onChange: (list: TierList) => void;
}) {
  const [sizes] = React.useState(handleSizes);
  const [hovered, setHovered] = React.useState(false);
  // Null while it isn't dragged
  const [dragY, setDragY] = React.useState<number | null>(null);
  const dragging = dragY !== null;
  const hoverTimer = React.useRef<number | undefined>(undefined);
  const hitRef = React.useRef<Konva.Rect>(null);
  const ticksRef = React.useRef<Konva.Group>(null);
  const lineRef = React.useRef<Konva.Rect>(null);
  // The list as it is now, so a drag never writes back one from before an undo or an import
  // that landed meanwhile
  const listRef = React.useRef(list);
  React.useLayoutEffect(() => {
    listRef.current = list;
  });
  // Called on unmount too, so a drag never writes to another board
  const stopDrag = React.useRef<(() => void) | null>(null);
  React.useEffect(
    () => () => {
      window.clearTimeout(hoverTimer.current);
      stopDrag.current?.();
    },
    []
  );
  const px = (n: number) => n / (scale || 1);
  const half = Math.min(px(sizes.hit / 2), CARDS_PADDING);
  const lit = hovered || dragging;
  useFade(lineRef, lit, '--duration-hover');
  useFade(ticksRef, dragging, '--duration-fade');
  const x = list.labelWidth;

  const setCursor = (cursor: string) => {
    const container = hitRef.current?.getStage()?.container();
    if (container) container.style.cursor = cursor;
  };

  const startDrag = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (e.evt.pointerType === 'touch' || e.evt.button !== 0) return;
    e.cancelBubble = true;
    e.evt.preventDefault();
    const stage = e.target.getStage();
    const layer = e.target.getLayer();
    if (!stage || !layer) return;
    window.clearTimeout(hoverTimer.current);
    let width = listRef.current.labelWidth;
    const pointer = (evt: PointerEvent) => {
      stage.setPointersPositions(evt);
      return layer.getRelativePointerPosition();
    };
    setDragY(pointer(e.evt)?.y ?? height / 2);
    const move = (evt: PointerEvent) => {
      const point = pointer(evt);
      if (!point) return;
      setDragY(point.y);
      const next = nearestLabelWidth(point.x);
      if (next === width) return;
      width = next;
      onChange({ ...listRef.current, labelWidth: next });
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      stopDrag.current = null;
    };
    const end = (evt: PointerEvent) => {
      stop();
      setDragY(null);
      // It stays lit only while the pointer is still on the strip
      const point = pointer(evt);
      const over =
        point !== null && Math.abs(point.x - width) <= half && point.y >= 0 && point.y <= height;
      setHovered(over);
      setCursor(over ? 'col-resize' : '');
    };
    stopDrag.current = stop;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const name = LABEL_WIDTH_NAMES[LABEL_WIDTHS.findIndex((w) => w === x)] ?? '';
  const nameWidth = React.useMemo(
    () => textWidth(name, font, NAME_SIZE) + NAME_PADDING.x * 2 + NAME_LINE * 2,
    [name, font]
  );
  const nameHeight = NAME_LINE_HEIGHT + NAME_PADDING.y * 2 + NAME_LINE * 2;
  const nameY = Math.min(
    Math.max(dragY ?? 0, px(nameHeight / 2)),
    Math.max(px(nameHeight / 2), height - px(nameHeight / 2))
  );
  return (
    <Layer name="editor">
      <Group ref={ticksRef} opacity={0} listening={false}>
        {LABEL_WIDTHS.flatMap((w) =>
          [0, height - px(TICK_LENGTH)].map((y) => (
            <Rect
              key={`${w}-${y}`}
              x={w - px(sizes.line) / 2}
              y={y}
              width={px(sizes.line)}
              height={px(TICK_LENGTH)}
              cornerRadius={px(sizes.line) / 2}
              fill={STORM_300}
              opacity={w === x ? 1 : TICK_FAINT}
            />
          ))
        )}
      </Group>
      <Rect
        ref={lineRef}
        opacity={0}
        x={x - px(sizes.line) / 2}
        width={px(sizes.line)}
        height={height}
        fill={STORM_300}
        shadowColor={STORM_300}
        shadowBlur={px(EDGE_GLOW)}
        shadowOpacity={EDGE_GLOW_OPACITY}
        listening={false}
      />
      {dragging && (
        <Group
          x={x + px(sizes.hit / 2 + NAME_GAP)}
          y={nameY - px(nameHeight / 2)}
          listening={false}
        >
          <Rect
            x={px(NAME_LINE / 2)}
            y={px(NAME_LINE / 2)}
            width={px(nameWidth - NAME_LINE)}
            height={px(nameHeight - NAME_LINE)}
            fill={PETREL_850}
            stroke={PETREL_700}
            strokeWidth={px(NAME_LINE)}
            cornerRadius={px(NAME_RADIUS)}
            shadowColor={PETREL_950}
            shadowOffsetY={px(NAME_SHADOW.y)}
            shadowBlur={px(NAME_SHADOW.blur)}
            shadowOpacity={NAME_SHADOW.opacity}
          />
          <Text
            x={px(NAME_LINE + NAME_PADDING.x)}
            y={px(NAME_LINE + NAME_PADDING.y)}
            text={name}
            fontFamily={font}
            fontSize={px(NAME_SIZE)}
            lineHeight={NAME_LINE_HEIGHT / NAME_SIZE}
            fill={PETREL_100}
          />
        </Group>
      )}
      <Rect
        ref={hitRef}
        x={x - half}
        width={half * 2}
        height={height}
        onPointerEnter={(e) => {
          if (e.evt.pointerType === 'touch') return;
          setCursor('col-resize');
          window.clearTimeout(hoverTimer.current);
          hoverTimer.current = window.setTimeout(() => setHovered(true), sizes.delay);
        }}
        onPointerLeave={() => {
          window.clearTimeout(hoverTimer.current);
          if (dragging) return;
          setHovered(false);
          setCursor('');
        }}
        onPointerDown={startDrag}
      />
    </Layer>
  );
}

// From wherever it is. Nothing runs when it's already there, so nothing does as it mounts.
function useFade(ref: React.RefObject<Konva.Node | null>, shown: boolean, token: string) {
  React.useEffect(() => {
    const node = ref.current;
    const opacity = shown ? 1 : 0;
    if (!node || node.opacity() === opacity) return;
    const ms = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 0
      : readDuration(token);
    if (!ms) {
      node.opacity(opacity);
      return;
    }
    const tween = new Konva.Tween({
      node,
      opacity,
      duration: ms / 1000,
      easing: Konva.Easings.EaseOut,
    });
    tween.play();
    return () => tween.destroy();
  }, [ref, shown, token]);
}

const LABEL_PADDING = 6;
const LABEL_FONT_SIZE = 30;
const LABEL_MIN_FONT_SIZE = 12;
const LABEL_FONT_WEIGHT = '900';
// A share of the font size
const LABEL_STROKE_SHARE = 1 / 6;

let measureContext: CanvasRenderingContext2D | null = null;

// Words are never split: Konva's own word wrap splits words that don't fit ("Commen" /
// "t"), so a word too long for the box makes the whole label smaller. At the smallest size,
// what still doesn't fit overflows evenly on both sides.
function fitLabel(name: string, fontFamily: string, width: number, height: number) {
  measureContext ??= document.createElement('canvas').getContext('2d');
  if (!measureContext) return { text: name, size: LABEL_FONT_SIZE };
  const ctx = measureContext;
  const wrap = (size: number) => {
    ctx.font = `${LABEL_FONT_WEIGHT} ${size}px ${fontFamily}`;
    // The outline adds half its width on each side
    const maxWidth = width - LABEL_PADDING * 2 - size * LABEL_STROKE_SHARE;
    const lines = name.split('\n').flatMap((paragraph) => {
      const lines: string[] = [];
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const last = lines.at(-1);
        if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= maxWidth) {
          lines[lines.length - 1] = `${last} ${word}`;
        } else {
          lines.push(word);
        }
      }
      // An empty line (two line breaks in a row) keeps its place
      return lines.length ? lines : [''];
    });
    const fits =
      lines.every((line) => ctx.measureText(line).width <= maxWidth) &&
      lines.length * size + size * LABEL_STROKE_SHARE <= height - LABEL_PADDING * 2;
    return { text: lines.join('\n'), fits };
  };
  for (let size = LABEL_FONT_SIZE; size > LABEL_MIN_FONT_SIZE; size--) {
    const { text, fits } = wrap(size);
    if (fits) return { text, size };
  }
  return { text: wrap(LABEL_MIN_FONT_SIZE).text, size: LABEL_MIN_FONT_SIZE };
}

function TierLabel({
  name,
  color,
  y,
  width,
  height,
  fontFamily,
  onEdit,
}: {
  name: string;
  color: string;
  y: number;
  width: number;
  height: number;
  fontFamily: string;
  onEdit: () => void;
}) {
  const { text, size } = React.useMemo(
    () => fitLabel(name, fontFamily, width, height),
    [name, fontFamily, width, height]
  );
  return (
    <Group y={y} onDblClick={onEdit} onDblTap={onEdit}>
      <Rect width={width} height={height} fill={color} />
      <Text
        text={text}
        width={width}
        height={height}
        align="center"
        verticalAlign="middle"
        wrap="none"
        lineHeight={1}
        fontFamily={fontFamily}
        fontStyle={LABEL_FONT_WEIGHT}
        fontSize={size}
        fill={PETREL_50}
        stroke={PETREL_950}
        strokeWidth={size * LABEL_STROKE_SHARE}
        fillAfterStrokeEnabled
        lineJoin="round"
      />
    </Group>
  );
}
