'use client';

import type Konva from 'konva';
import React from 'react';
import { Circle, Group, Layer, Line, Rect, Text } from 'react-konva';
import { TOUCH_SLOP, holdPress } from '../ui/pointer';
import { easeOut, readDuration } from '../ui/motion';
import { PETREL_50, PETREL_950, darkReadsBetter } from '../color';
import { selectedLast, type CardPlacement } from '../graphics/types';
import CardNode from './CardNode';
import { BOARD_HEIGHT, CARD_WIDTH } from './size';
import { newEnlarger } from './enlarge';
import { newSlide, slideCards } from './slide';
import {
  TRAY_HINT,
  TRAY_HINT_SIZE,
  TRAY_RADIUS,
  layoutTray,
  trayHeight,
  trayRowWidth,
  type OneRow,
  type Tray,
} from './tray';

// Dark text needs more strength to read on a light tray (about 3:1 on Petrel 100) than
// white does on a dark one
const HINT_DARK = PETREL_950;
const HINT_LIGHT = '#ffffff';
const HINT_OPACITY = { light: 0.45, dark: 0.6 };
// Feather's 24-unit grid
const ICON_GRID = 24;
// 1px at 16px, as every icon's is
const ICON_LINE = 1.5;
const HINT_ICON_GAP = 4;

let measureContext: CanvasRenderingContext2D | null = null;

function textWidth(text: string, fontSize: number, fontFamily: string) {
  measureContext ??= document.createElement('canvas').getContext('2d');
  if (!measureContext) return 0;
  measureContext.font = `${fontSize}px ${fontFamily}`;
  return measureContext.measureText(text).width;
}

// Named `editor`: left out of exports
function TrayHint({
  width,
  height,
  scale,
  fontFamily,
  dark,
}: {
  width: number;
  height: number;
  scale: number;
  fontFamily: string;
  dark: boolean;
}) {
  const color = dark ? HINT_DARK : HINT_LIGHT;
  const fontSize = TRAY_HINT_SIZE / (scale || 1);
  const gap = HINT_ICON_GAP / (scale || 1);
  const textW = textWidth(TRAY_HINT, fontSize, fontFamily);
  const left = (width - (fontSize + gap + textW)) / 2;
  const icon = fontSize / ICON_GRID;
  return (
    <Group name="editor" opacity={HINT_OPACITY[dark ? 'dark' : 'light']} listening={false}>
      <Group x={left} y={(height - fontSize) / 2} scaleX={icon} scaleY={icon}>
        <Circle x={12} y={12} radius={10} stroke={color} strokeWidth={ICON_LINE} />
        <Line points={[12, 16, 12, 12]} stroke={color} strokeWidth={ICON_LINE} lineCap="round" />
        <Line points={[12, 8, 12, 8.01]} stroke={color} strokeWidth={ICON_LINE} lineCap="round" />
      </Group>
      <Text
        x={left + fontSize + gap}
        y={0}
        height={height}
        verticalAlign="middle"
        text={TRAY_HINT}
        fontFamily={fontFamily}
        fontSize={fontSize}
        fill={color}
      />
    </Group>
  );
}

// The group is named `tray` and its box `trayBox`, so the export can set it flush and
// square under the board

// In pixels, for wheels that scroll by lines
const WHEEL_LINE = 16;

// In on-screen pixels: how wide a scrolling tray's edge shades are, and how far it scrolls
// before one fades fully in
const SHADE_WIDTH = 48;
const SHADE_FADE = 24;
// 60%, as the page's scroll shade is
const SHADE_COLOR = `${PETREL_950}99`;
const SHADE_CLEAR = `${PETREL_950}00`;
// In on-screen pixels. ARROW_HIT is --tb-touch-target's radius.
const ARROW_SIZE = 32;
// --tb-radius
const ARROW_CORNER = 4;
const ARROW_OPACITY = 0.72;
const ARROW_HIT = 22;
const ARROW_INSET = 24;
const CHEVRON = 4;
const CHEVRON_LINE = 1.5;
// A share of the tray's width
const ARROW_STEP = 0.75;

function EdgeShade({
  side,
  strength,
  trayWidth,
  height,
  scale,
  onStep,
}: {
  side: 'left' | 'right';
  strength: number;
  trayWidth: number;
  height: number;
  scale: number;
  onStep: () => void;
}) {
  if (strength <= 0) return null;
  const s = scale || 1;
  const width = SHADE_WIDTH / s;
  const radius = TRAY_RADIUS / s;
  const left = side === 'left';
  const arrowX = left ? ARROW_INSET / s : trayWidth - ARROW_INSET / s;
  const point = (CHEVRON / s) * (left ? -1 : 1);
  return (
    <Group name="editor" opacity={strength}>
      <Rect
        listening={false}
        x={left ? 0 : trayWidth - width}
        width={width}
        height={height}
        cornerRadius={left ? [radius, 0, 0, radius] : [0, radius, radius, 0]}
        fillLinearGradientStartPoint={{ x: left ? 0 : width, y: 0 }}
        fillLinearGradientEndPoint={{ x: left ? width : 0, y: 0 }}
        fillLinearGradientColorStops={[0, SHADE_COLOR, 1, SHADE_CLEAR]}
      />
      <Group
        x={arrowX}
        y={height / 2}
        onClick={(e) => {
          e.cancelBubble = true;
          if (e.evt.button === 0) onStep();
        }}
        onTap={(e) => {
          e.cancelBubble = true;
          onStep();
        }}
        onPointerDown={(e) => {
          // Not a pan or a card's drag
          e.cancelBubble = true;
        }}
      >
        <Circle radius={ARROW_HIT / s} fill="transparent" />
        <Rect
          x={-ARROW_SIZE / 2 / s}
          y={-ARROW_SIZE / 2 / s}
          width={ARROW_SIZE / s}
          height={ARROW_SIZE / s}
          cornerRadius={ARROW_CORNER / s}
          fill={PETREL_950}
          opacity={ARROW_OPACITY}
          listening={false}
        />
        <Line
          points={[-point / 2, -CHEVRON / s, point / 2, 0, -point / 2, CHEVRON / s]}
          stroke={PETREL_50}
          strokeWidth={CHEVRON_LINE / s}
          lineCap="round"
          lineJoin="round"
          listening={false}
        />
      </Group>
    </Group>
  );
}

const spotsOf = (placements: CardPlacement[]) =>
  new Map(
    placements.map((p) => [p.item.id, { x: p.x, y: p.y, scale: p.width / CARD_WIDTH }] as const)
  );

export default React.memo(function CardTray({
  tray,
  width,
  left,
  top,
  scale,
  border,
  fontFamily,
  onSelect,
  onCardMenu,
  onCardDrop,
  onPick,
  onFindCards,
  onTrayMenu,
  listening,
  opacity,
  boardCardWidth,
  hintFont,
  showHint,
  arriving,
  selectedId,
  enlarges,
  oneRow,
  pan,
  onPan,
}: {
  tray: Tray;
  // In design pixels, `left` from the board's: the board is centered over the tray, so it's
  // negative
  width: number;
  left: number;
  // Design pixels
  top: number;
  // On-screen pixels per design pixel
  scale: number;
  border: string;
  fontFamily: string;
  onSelect: (id: string | null) => void;
  onCardMenu: (id: string, x: number, y: number) => void;
  // The card's top-left corner on the board (design pixels)
  onCardDrop: (id: string, x: number, y: number) => void;
  onPick: () => void;
  onFindCards: () => void;
  // In the stage's on-screen pixels
  onTrayMenu: (x: number, y: number) => void;
  listening: boolean;
  opacity: number;
  boardCardWidth: number;
  hintFont: string;
  showHint: boolean;
  arriving: ReadonlySet<string>;
  selectedId: string | null;
  // Whether the mouse enlarges the card it's on: not under a menu
  enlarges: boolean;
  // Phones and tablets: every card in one row at this width, scrolled sideways by `pan`
  // (design pixels)
  oneRow: OneRow;
  pan: number;
  onPan: (pan: number) => void;
}) {
  const height = trayHeight(oneRow);
  const maxPan = oneRow ? Math.max(0, trayRowWidth(tray.items.length, oneRow) - width) : 0;
  const clampPan = (next: number) => Math.min(maxPan, Math.max(0, next));
  const placements = layoutTray(tray, width, oneRow);
  const cardsRef = React.useRef<Konva.Group>(null);
  const slide = React.useRef<ReturnType<typeof newSlide> | null>(null);
  // An event, so picking a card or scrolling mid-slide doesn't end it
  const slideTo = React.useEffectEvent((spots: ReturnType<typeof spotsOf>) => {
    if (!cardsRef.current) return;
    slide.current = slide.current ?? newSlide();
    slideCards(slide.current, cardsRef.current, spots, selectedId, pan);
  });
  React.useLayoutEffect(() => {
    slideTo(spotsOf(layoutTray(tray, width, oneRow)));
  }, [tray, width, oneRow]);
  React.useLayoutEffect(() => {
    if (slide.current) slide.current.pan = pan;
  }, [pan]);
  React.useEffect(() => () => slide.current?.stop(), []);
  // A phone's cards aren't hovered, and a tap there would leave one enlarged
  const hoverable = enlarges && oneRow === false && matchMedia('(hover: hover)').matches;
  const [enlarger] = React.useState(newEnlarger);
  React.useEffect(() => {
    // Its card may have gone or moved
    return () => enlarger.leave(true);
  }, [enlarger, tray, width, hoverable]);
  React.useEffect(() => enlarger.pick(selectedId), [enlarger, selectedId]);
  const hoverCard = (e: Konva.KonvaEventObject<MouseEvent>) => {
    const card = e.target.findAncestor('.card') as Konva.Group | undefined;
    // A press keeps it, so a click to pick it doesn't make it shrink and grow again
    if (e.evt.buttons) return;
    const home = card && spotsOf(placements).get(card.id());
    if (hoverable && card && home) enlarger.enter(card, home, width);
    else enlarger.leave();
  };
  // The card width changes as the sidebar folds; the gestures only need whether it's a row
  const isOneRow = oneRow !== false;

  // Cards don't start their own drags in the one-row tray on a touch screen, or a swipe
  // along the row would pick one up: past TOUCH_SLOP, sideways pans the tray, and up or
  // down drags the card it started on
  const gesture = React.useRef<{
    id: number;
    x: number;
    y: number;
    pan: number;
    card: Konva.Node | null;
    // Only a finger pans; a pen or mouse past the slop drags the card in any direction
    pans: boolean;
    mode: 'wait' | 'pan' | 'done';
  } | null>(null);
  const panned = React.useRef(false);
  // Whether the press before did: Konva counts its release as a double tap's first
  const pannedBefore = React.useRef(false);
  const latest = React.useRef({ scale, clampPan, onPan });
  React.useLayoutEffect(() => {
    latest.current = { scale, clampPan, onPan };
  });
  React.useEffect(() => {
    if (!isOneRow) return;
    let frame = 0;
    let pending: number | null = null;
    const move = (e: PointerEvent) => {
      const g = gesture.current;
      if (!g || e.pointerId !== g.id) return;
      const dx = e.clientX - g.x;
      const dy = e.clientY - g.y;
      if (g.mode === 'wait' && Math.hypot(dx, dy) > TOUCH_SLOP) {
        if (g.pans && Math.abs(dx) > Math.abs(dy)) {
          g.mode = 'pan';
          panned.current = true;
        } else {
          g.mode = 'done';
          const card = g.card;
          if (card) {
            card.draggable(true);
            card.startDrag();
            const settle = () => {
              card.off('dragend.trayPan');
              card.draggable(false);
            };
            // A drag that didn't start (no pointer known to the stage, or the card still
            // flying in) leaves it as it was, so later swipes on it still pan
            if (card.isDragging()) card.on('dragend.trayPan', settle);
            else settle();
          }
        }
      }
      // Once a frame, however often the pointer reports
      if (g.mode === 'pan') {
        const { scale: s, clampPan: clamp } = latest.current;
        pending = clamp(g.pan - dx / (s || 1));
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (pending !== null) latest.current.onPan(pending);
          pending = null;
        });
      }
    };
    const end = (e: PointerEvent) => {
      if (gesture.current?.id === e.pointerId) gesture.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [isOneRow]);
  const scrollFrame = React.useRef(0);
  React.useEffect(() => () => cancelAnimationFrame(scrollFrame.current), []);
  const scrollBy = (direction: 1 | -1) => {
    cancelAnimationFrame(scrollFrame.current);
    const from = pan;
    const to = clampPan(pan + direction * width * ARROW_STEP);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onPan(to);
      return;
    }
    const start = performance.now();
    const duration = readDuration('--duration-move') || 1;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      latest.current.onPan(from + (to - from) * easeOut(t));
      if (t < 1) scrollFrame.current = requestAnimationFrame(step);
    };
    scrollFrame.current = requestAnimationFrame(step);
  };
  const touchPans = isOneRow && matchMedia('(pointer: coarse)').matches;

  const trayPress = React.useRef<(() => void) | null>(null);
  const trayLongPressed = React.useRef(false);
  const cancelTrayPress = () => {
    trayPress.current?.();
    trayPress.current = null;
  };
  const startTrayPress = (e: Konva.KonvaEventObject<PointerEvent>) => {
    cancelTrayPress();
    trayLongPressed.current = false;
    if (e.evt.pointerType === 'mouse') return;
    const at = e.target.getStage()?.getPointerPosition();
    trayPress.current = holdPress(e.evt, () => {
      trayLongPressed.current = true;
      if (at) onTrayMenu(at.x, at.y);
    });
  };
  React.useEffect(() => () => cancelTrayPress(), []);

  return (
    <Layer listening={listening} opacity={opacity}>
      <Group
        name="tray"
        x={left}
        y={top}
        onMouseMove={hoverCard}
        onMouseLeave={() => enlarger.leave()}
        onPointerDown={(e) => {
          cancelAnimationFrame(scrollFrame.current);
          pannedBefore.current = panned.current;
          panned.current = false;
          if (!touchPans) return;
          gesture.current = {
            id: e.evt.pointerId,
            x: e.evt.clientX,
            y: e.evt.clientY,
            pan,
            card: e.target.findAncestor('.card') ?? null,
            pans: e.evt.pointerType === 'touch',
            mode: 'wait',
          };
        }}
        // The tap a pan ends with isn't one for the stage either
        onTap={(e) => {
          if (panned.current) e.cancelBubble = true;
        }}
        onDblTap={(e) => {
          if (panned.current || pannedBefore.current) e.cancelBubble = true;
        }}
        onWheel={(e) => {
          if (!maxPan) return;
          cancelAnimationFrame(scrollFrame.current);
          // Firefox reports a mouse wheel in lines
          const lines = e.evt.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE : 1;
          const delta = (e.evt.deltaX || (e.evt.shiftKey ? e.evt.deltaY : 0)) * lines;
          if (!delta) return;
          e.evt.preventDefault();
          onPan(clampPan(pan + delta / (scale || 1)));
        }}
      >
        <Rect
          // `background`, so pressing it deselects, as the board's does
          name="background trayBox"
          width={width}
          height={height}
          fill={tray.color}
          cornerRadius={TRAY_RADIUS / (scale || 1)}
          onClick={(e) => {
            if (e.evt.button === 0) onPick();
          }}
          onDblClick={(e) => {
            if (e.evt.button === 0) onFindCards();
          }}
          onPointerDown={startTrayPress}
          onTap={() => {
            // Not the tap a long press ends with
            if (trayLongPressed.current) trayLongPressed.current = false;
            else if (!panned.current) onPick();
          }}
          onContextMenu={(e) => {
            e.evt.preventDefault();
            // Android's own long press can come before the timer
            cancelTrayPress();
            if (trayLongPressed.current) return;
            const pointer = e.target.getStage()?.getPointerPosition();
            if (pointer) onTrayMenu(pointer.x, pointer.y);
            // Nor does the tap its finger ends with pick the tray
            if (e.evt.pointerType && e.evt.pointerType !== 'mouse') trayLongPressed.current = true;
          }}
        />
        {showHint && tray.items.length === 0 && (
          <TrayHint
            width={width}
            height={height}
            scale={scale}
            fontFamily={hintFont}
            dark={darkReadsBetter(tray.color, HINT_DARK)}
          />
        )}
        {/* The export takes the clip and the scroll off by these names */}
        <Group name="trayClip" clipX={0} clipY={0} clipWidth={width} clipHeight={height}>
          <Group ref={cardsRef} name="trayCards" x={-pan}>
            {selectedLast(placements, selectedId).map(({ item, x, y, width: cardWidth }) => (
              <CardNode
                key={item.id}
                item={item}
                x={x}
                y={y}
                width={cardWidth}
                fontFamily={fontFamily}
                borderColor={item.split ? border : null}
                dividerColor={border}
                onSelect={() => {
                  if (!panned.current) onSelect(item.id);
                }}
                onDeselect={() => {
                  if (!panned.current) onSelect(null);
                }}
                onMenu={(menuX, menuY) => {
                  if (!panned.current) onCardMenu(item.id, menuX, menuY);
                }}
                hidden={arriving.has(item.id)}
                raised={item.id === selectedId}
                draggable={!touchPans}
                // Not to a size under the board's on its way there, to grow again
                dragFrom={() => {
                  const spot = enlarger.take();
                  return spot && { ...spot, via: Math.max(cardWidth, boardCardWidth) };
                }}
                dragWidth={(center) => (center.y > BOARD_HEIGHT ? cardWidth : boardCardWidth)}
                onDragEnd={(cardX, cardY) => {
                  // Dropped in its new place, it doesn't slide there from the old one
                  slide.current?.shown.delete(item.id);
                  onCardDrop(item.id, cardX - pan + left, cardY + top);
                }}
              />
            ))}
          </Group>
        </Group>
        {maxPan > 0 && (
          <>
            <EdgeShade
              side="left"
              strength={Math.min(1, pan / (SHADE_FADE / (scale || 1)))}
              trayWidth={width}
              height={height}
              scale={scale}
              onStep={() => scrollBy(-1)}
            />
            <EdgeShade
              side="right"
              strength={Math.min(1, (maxPan - pan) / (SHADE_FADE / (scale || 1)))}
              trayWidth={width}
              height={height}
              scale={scale}
              onStep={() => scrollBy(1)}
            />
          </>
        )}
      </Group>
    </Layer>
  );
});
