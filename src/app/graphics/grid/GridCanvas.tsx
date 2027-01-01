'use client';

import type Konva from 'konva';
import React from 'react';
import { Group, Layer, Rect, Text } from 'react-konva';
import CardNode from '../../canvas/CardNode';
import { BOARD_HEIGHT, CARD_CORNER_RADIUS, CARD_WIDTH, boardWidth } from '../../canvas/size';
import { EMPTY_SLOT_OPACITY, inkOn } from '../../color';
import { textWidth } from '../../canvas/textWidth';
import { selectedLast, type CanvasProps } from '../types';
import {
  CAP_HEIGHT,
  TITLE_SIZE,
  gridLayout,
  layoutCards,
  moveCard,
  nearestSlot,
  shownTitle,
  slotAt,
  type Grid,
} from './model';

// Loaded in Editor.tsx
const TITLE_WEIGHT = '900';
const LABEL_WEIGHT = '500';
// Design pixels, at the board's sides
const TITLE_PADDING = 24;
// Text shrinks to fit its width down to this share of its size, then is cut short
const MIN_SHRINK = 0.6;
const LINE_HEIGHT = 1.5;

export default React.memo(function GridCanvas({
  graphic: grid,
  fontFamily,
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
}: CanvasProps<Grid>) {
  const { boxes, title } = gridLayout(grid);
  const width = boardWidth(grid.shape);
  const ink = inkOn(grid.background);

  const slotUnder = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const point = e.currentTarget.getRelativePointerPosition();
    return point ? slotAt(grid, point) : -1;
  };
  // Clicks on a card are the card's own
  const pickSlot = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (e.target.findAncestor('.card')) return;
    const slot = slotUnder(e);
    if (slot >= 0) onPickTarget(slot, e.target.hasName('background'));
  };

  return (
    <Layer
      onClick={(e) => {
        if (e.evt.button === 0) pickSlot(e);
      }}
      // A tap's press never reaches the stage as a mouse press, which is what deselects
      onTap={(e) => {
        if (!e.target.findAncestor('.card') && slotUnder(e) < 0) onSelect(null);
        pickSlot(e);
      }}
      // The first click or tap picked the slot. A label's double click is its own (onEdit).
      onDblClick={(e) => {
        if (e.evt.button === 0 && e.target.hasName('background') && slotUnder(e) >= 0) {
          onFindCards();
        }
      }}
      onDblTap={(e) => {
        if (e.target.hasName('background') && slotUnder(e) >= 0) onFindCards();
      }}
    >
      <Rect name="background" width={width} height={BOARD_HEIGHT} fill={grid.background} />
      {shownTitle(grid) && (
        <Line
          text={grid.title}
          x={TITLE_PADDING}
          y={title.y}
          width={width - TITLE_PADDING * 2}
          height={title.height}
          size={TITLE_SIZE}
          weight={TITLE_WEIGHT}
          color={grid.titleColor ?? ink}
          fontFamily={fontFamily}
          onEdit={() => onEditSetting('title')}
        />
      )}
      {grid.slots.map((slot, i) => {
        const { x, y, width, height, labelHeight, labelSize } = boxes[i];
        return (
          <React.Fragment key={slot.id}>
            {!slot.item && (
              // Not listening, so a press on it is one on the board's empty space
              <Rect
                x={x}
                y={y}
                width={width}
                height={height}
                cornerRadius={(CARD_CORNER_RADIUS * width) / CARD_WIDTH}
                fill={ink}
                opacity={EMPTY_SLOT_OPACITY}
                listening={false}
              />
            )}
            {labelHeight > 0 && (
              <Line
                text={slot.name}
                x={x}
                y={y - labelHeight}
                width={width}
                height={labelHeight}
                size={labelSize}
                weight={LABEL_WEIGHT}
                color={grid.labelColor ?? ink}
                fontFamily={fontFamily}
                onEdit={() => onEditSetting(`slot:${i}`)}
              />
            )}
          </React.Fragment>
        );
      })}
      {selectedLast(layoutCards(grid), selectedId).map(({ item, x, y, width, height }) => (
        <CardNode
          key={item.id}
          item={item}
          x={x}
          y={y}
          width={width}
          fontFamily={fontFamily}
          borderColor={item.split ? grid.border : null}
          dividerColor={grid.border}
          onSelect={() => onSelect(item.id)}
          onDeselect={() => onSelect(null)}
          onMenu={(menuX, menuY) => onCardMenu(item.id, menuX, menuY)}
          dragWidth={cardDragWidth}
          hidden={arriving.has(item.id)}
          raised={item.id === selectedId}
          onDragEnd={(cardX, cardY) => {
            if (onCardDrop(item.id, cardX, cardY)) return;
            const center = { x: cardX + width / 2, y: cardY + height / 2 };
            onChange(moveCard(grid, item.id, nearestSlot(grid, center)));
          }}
        />
      ))}
    </Layer>
  );
});

// `y` is the top of its capitals; `height`, what takes a double click
function Line({
  text,
  x,
  y,
  width,
  height,
  size,
  weight,
  color,
  fontFamily,
  onEdit,
}: {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  size: number;
  weight: string;
  color: string;
  fontFamily: string;
  onEdit: () => void;
}) {
  const wide = textWidth(text, fontFamily, size, weight);
  const fontSize = size * Math.max(MIN_SHRINK, Math.min(1, width / (wide || 1)));
  return (
    <Group x={x} y={y} onDblClick={onEdit} onDblTap={onEdit}>
      {/* The whole line takes the double click, not just its letters */}
      <Rect width={width} height={height} />
      <Text
        text={text}
        // Inter's capitals are centered in its line, and Konva drops a line taller than its
        // box, so the box is a line centered on them
        y={(size * CAP_HEIGHT - size * LINE_HEIGHT) / 2}
        width={width}
        height={size * LINE_HEIGHT}
        align="center"
        verticalAlign="middle"
        wrap="none"
        // Not when it fits, where rounding could cut its last letter
        ellipsis={wide * MIN_SHRINK > width}
        fontFamily={fontFamily}
        fontStyle={weight}
        fontSize={fontSize}
        fill={color}
      />
    </Group>
  );
}
