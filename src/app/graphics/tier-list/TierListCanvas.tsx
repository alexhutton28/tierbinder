'use client';

import type Konva from 'konva';
import React from 'react';
import { Group, Label, Layer, Line, Rect, Tag, Text } from 'react-konva';
import CardNode from '../../canvas/CardNode';
import { PETREL_100, PETREL_700, PETREL_850, PETREL_950, STORM_300, WHITE } from '../../color';
import { readDuration } from '../../ui/motion';
import { BOARD_HEIGHT, boardWidth } from '../../canvas/size';
import { selectedLast, type CanvasProps } from '../types';
import {
  CARDS_PADDING,
  LABEL_WIDTHS,
  LABEL_WIDTH_NAMES,
  SEPARATOR_WIDTH,
  dropTarget,
  layoutCards,
  moveCard,
  nearestLabelWidth,
  tierAt,
  tierHeight,
  type TierList,
} from './model';

// The tier list on the canvas: tier labels and rows, separators, the cards, and the
// labels' edge, which a mouse or pen drags to change Label Width.

export default function TierListCanvas({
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
  selectedId,
}: CanvasProps<TierList>) {
  const placements = layoutCards(list);
  const rowHeight = tierHeight(list);
  const width = boardWidth(list.shape);

  // Clicking a tier's row outside its cards picks that tier; clicks on a card are the
  // card's own (they open its menu)
  const pickTier = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const stage = e.target.getStage();
    const pointer = stage?.getPointerPosition();
    if (!pointer || e.target.findAncestor('.card')) return;
    onPickTarget(tierAt(list, pointer.y / stage!.scaleY()), e.target.hasName('background'));
  };

  return (
    <>
      <Layer
        onClick={(e) => {
          if (e.evt.button === 0) pickTier(e);
        }}
        onTap={pickTier}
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
        {selectedLast(placements, selectedId).map(({ item, tierIndex, x, y, width, height }) => (
          <CardNode
            key={item.id}
            item={item}
            x={x}
            y={y}
            width={width}
            fontFamily={fontFamily}
            // Split cards always have a border and divider: the tier's color if tier
            // borders are on, else the board's border color
            borderColor={
              list.tierCardBorders ? list.tiers[tierIndex].color : item.split ? list.border : null
            }
            dividerColor={list.tierCardBorders ? list.tiers[tierIndex].color : list.border}
            onSelect={() => onSelect(item.id)}
            onDeselect={() => onSelect(null)}
            onMenu={(menuX, menuY) => onCardMenu(item.id, menuX, menuY)}
            dragWidth={cardDragWidth}
            hidden={arriving.has(item.id)}
            raised={item.id === selectedId}
            onDragEnd={(cardX, cardY) => {
              if (onCardDrop(item.id, cardX, cardY)) return;
              const target = dropTarget(list, item.id, cardX + width / 2, cardY + height / 2);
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
}

// The labels' edge's sizes, in on-screen pixels (divided by the board's scale where
// they're drawn). Its hit strip, line and hover delay are the sidebar's resize handle's
// (--tb-handle-hit, --tb-handle-line, --tb-handle-hover-delay in globals.css, read once);
// the strip never reaches past the gap before the cards (CARDS_PADDING), so it doesn't
// cover them.
function handleSizes() {
  const style = getComputedStyle(document.body);
  const size = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
  return {
    hit: size('--tb-handle-hit'),
    line: size('--tb-handle-line'),
    delay: readDuration('--tb-handle-hover-delay'),
  };
}
// Its glow and its grip, a pill holding three dots, chosen by eye (see Exceptions)
const EDGE_GLOW = 8;
const EDGE_GLOW_OPACITY = 0.6;
const GRIP = { width: 10, height: 32, dot: 2, dotWidth: 4 };
// The lines marking the other widths while it's dragged: dashed, faint white, 1px
const STOP_DASH = [4, 4];
const STOP_OPACITY = 0.35;
const STOP_LINE = 1;
// The name beside it while it's dragged ("Label Width: Wide"): 12px (text-caption) at
// 500 weight, in a popup box (1px line, radius-small corners) 4px inside, 8px past the grip
const NAME_SIZE = 12;
const NAME_PADDING = 4;
const NAME_GAP = 8;
const NAME_LINE = 1;
const NAME_RADIUS = 4;

// Dragging the labels' edge with a mouse or pen snaps it to Narrow, Medium and Wide (the
// same Label Width as in Customize), cards making room as it goes. Hovering it (after the
// handle's delay) lights it with the col-resize cursor; while it's dragged the other
// widths show as dashed lines, and its name shows beside it. A pointer shortcut, in an
// editor-only layer, so exports leave it out, and only where there's a mouse or pen
// (any-pointer: fine), so it never takes taps on touch screens: they, keyboards and screen
// readers use Customize's Label Width. (On a device with both, a tap on the strip lands on
// it and does nothing.)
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
  const [dragging, setDragging] = React.useState(false);
  const hoverTimer = React.useRef<number | undefined>(undefined);
  const hitRef = React.useRef<Konva.Rect>(null);
  // The list as it is now, so a drag never writes back one from before an undo or an
  // import that landed meanwhile
  const listRef = React.useRef(list);
  React.useLayoutEffect(() => {
    listRef.current = list;
  });
  // Ends a drag under way: on unmount too, so it never writes to another board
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
    setDragging(true);
    let width = listRef.current.labelWidth;
    const move = (evt: PointerEvent) => {
      stage.setPointersPositions(evt);
      const point = layer.getRelativePointerPosition();
      if (!point) return;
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
      setDragging(false);
      // It stays lit, with the resize cursor, only while the pointer is still on the strip
      stage.setPointersPositions(evt);
      const point = layer.getRelativePointerPosition();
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
  return (
    <Layer name="editor">
      {dragging &&
        LABEL_WIDTHS.filter((w) => w !== x).map((w) => (
          <Line
            key={w}
            points={[w, 0, w, height]}
            stroke={WHITE}
            strokeWidth={px(STOP_LINE)}
            dash={STOP_DASH.map(px)}
            opacity={STOP_OPACITY}
            listening={false}
          />
        ))}
      {lit && (
        <Group listening={false}>
          <Rect
            x={x - px(sizes.line) / 2}
            width={px(sizes.line)}
            height={height}
            fill={STORM_300}
            shadowColor={STORM_300}
            shadowBlur={px(EDGE_GLOW)}
            shadowOpacity={EDGE_GLOW_OPACITY}
          />
          <Group x={x - px(GRIP.width) / 2} y={height / 2 - px(GRIP.height) / 2}>
            <Rect
              width={px(GRIP.width)}
              height={px(GRIP.height)}
              cornerRadius={px(GRIP.width) / 2}
              fill={STORM_300}
            />
            {[-1, 0, 1].map((i) => (
              <Rect
                key={i}
                x={px(GRIP.width - GRIP.dotWidth) / 2}
                y={px(GRIP.height / 2 - GRIP.dot / 2 + i * GRIP.dot * 2)}
                width={px(GRIP.dotWidth)}
                height={px(GRIP.dot)}
                cornerRadius={px(GRIP.dot) / 2}
                fill={PETREL_950}
              />
            ))}
          </Group>
        </Group>
      )}
      {dragging && (
        <Label
          x={x + px(GRIP.width / 2 + NAME_GAP)}
          // Centered on the grip: its text's line (lineHeight 1) and the padding around it
          y={height / 2 - px(NAME_SIZE / 2 + NAME_PADDING)}
          listening={false}
        >
          <Tag
            fill={PETREL_850}
            stroke={PETREL_700}
            strokeWidth={px(NAME_LINE)}
            cornerRadius={px(NAME_RADIUS)}
          />
          <Text
            text={`Label Width: ${name}`}
            fontFamily={font}
            fontStyle="500"
            fontSize={px(NAME_SIZE)}
            lineHeight={1}
            fill={PETREL_100}
            padding={px(NAME_PADDING)}
          />
        </Label>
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

const LABEL_PADDING = 6;
// Inter Black, shrinking from 30px for a name that doesn't fit, down to 12px
const LABEL_FONT_SIZE = 30;
const LABEL_MIN_FONT_SIZE = 12;
const LABEL_FONT_WEIGHT = '900';
// The outline, as a share of the font size
const LABEL_STROKE_SHARE = 1 / 6;

let measureContext: CanvasRenderingContext2D | null = null;

// Wraps a label at spaces to fit its box at the largest size that fits, from
// LABEL_FONT_SIZE down. Words are never split (Konva's own word wrap splits words that
// don't fit, e.g. "Commen" / "t"): a word too long for the box ("Charmander") makes the
// whole label smaller, as do too many lines. At the smallest size, what still doesn't fit
// overflows evenly on both sides.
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
  // The label's width (the list's Label Width) and its tier's height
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
        fill="#ffffff"
        stroke="#1b1b1b"
        strokeWidth={size * LABEL_STROKE_SHARE}
        fillAfterStrokeEnabled
        lineJoin="round"
      />
    </Group>
  );
}
