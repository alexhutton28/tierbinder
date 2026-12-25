'use client';

import React from 'react';
import Button from '../../ui/Button';
import ColorField from '../../ui/ColorField';
import Segmented from '../../ui/Segmented';
import Toggle from '../../ui/Toggle';
import { readDuration } from '../../ui/motion';
import styles from './TierListSettings.module.css';
import type { SettingsProps } from '../types';
import {
  LABEL_WIDTHS,
  LABEL_WIDTH_NAMES,
  MAX_TIERS,
  MIN_TIERS,
  addTier,
  moveTier,
  removeTier,
  type Tier,
  type TierList,
} from './model';

const plural = (count: number) => `${count} ${count === 1 ? 'Card' : 'Cards'}`;

const oneLine = (name: string) => name.replace(/\s+/g, ' ').trim();

const orderOf = (list: TierList) => list.tiers.map((t) => t.id).join(' ');

// The rows are measured as a drag starts; any change to the tiers' order (an undo, a tier
// added) ends it
type Drag = {
  index: number;
  id: string;
  order: string;
  pointerId: number;
  startY: number;
  dy: number;
  target: number;
  tops: number[];
  heights: number[];
  // A row's height and the gap after it: how far the rows it passes slide
  shift: number;
};

// It lands past every row whose middle its own middle has passed
function dropIndex(drag: Pick<Drag, 'index' | 'tops' | 'heights'>, dy: number) {
  const { index, tops, heights } = drag;
  const middle = tops[index] + heights[index] / 2 + dy;
  return tops.filter((top, i) => i !== index && top + heights[i] / 2 < middle).length;
}

function glide(row: HTMLElement, from: number, duration: number, easing: string) {
  try {
    row.animate([{ transform: `translateY(${from}px)` }, { transform: 'none' }], {
      duration,
      easing,
    });
  } catch {
    // An easing the browser can't read: it's already in place
  }
}

export default React.memo(function TierListSettings({
  graphic: list,
  onChange,
  focus,
  onNotify,
}: SettingsProps<TierList>) {
  const hintId = React.useId();
  const tierNameRefs = React.useRef<(HTMLTextAreaElement | null)[]>([]);
  const removeRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const addRef = React.useRef<HTMLButtonElement>(null);
  const moveHintId = React.useId();
  const rowsRef = React.useRef<HTMLDivElement>(null);
  const rowRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const handleRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const [dragState, setDragState] = React.useState<Drag | null>(null);
  // So letting go, then losing the pointer capture, ends a drag only once
  const dragRef = React.useRef<Drag | null>(null);
  // Each row's top by tier id as a drag ended, for their glide into place
  const dropped = React.useRef<Map<string, number> | null>(null);
  // A tier moved with the arrow keys, whose handle keeps focus
  const movedTo = React.useRef<number | null>(null);
  // Counted, so the same words twice are still read out
  const [moveNews, setMoveNews] = React.useState<{ n: number; text: string } | null>(null);
  // Where focus goes once the tiers change
  const focusNext = React.useRef<{ added: true } | { removed: number } | null>(null);

  // The one it mounts with was for before: switching the board's type and back would select
  // a name again
  const lastFocus = React.useRef(focus);
  React.useEffect(() => {
    if (!focus || focus === lastFocus.current) return;
    lastFocus.current = focus;
    const tier = focus.key.match(/^tier:(\d+)$/)?.[1];
    if (tier === undefined) return;
    // Selected, ready to type over
    const name = tierNameRefs.current[Number(tier)];
    name?.focus();
    name?.select();
  }, [focus]);

  const count = list.tiers.length;
  React.useEffect(() => {
    const next = focusNext.current;
    focusNext.current = null;
    if (!next) return;
    if ('added' in next) {
      // Not on touch screens, where it would bring up the keyboard
      const name = tierNameRefs.current[count - 1];
      if (matchMedia('(pointer: coarse)').matches) return;
      name?.focus();
      name?.select();
      return;
    }
    // The last tier left can't be removed, so its button is disabled
    if (count <= MIN_TIERS) addRef.current?.focus();
    else removeRefs.current[Math.min(next.removed, count - 1)]?.focus();
  }, [count]);

  const remove = (index: number) => {
    const removed = removeTier(list, index);
    if (!removed) return;
    focusNext.current = { removed: index };
    onChange((l) => removeTier(l, index)?.list ?? l);
    onNotify(
      [
        removed.moved
          ? `Tier Removed; Moved ${plural(removed.moved)} to the Card Tray`
          : 'Tier Removed',
        ...(removed.left
          ? [`${plural(removed.left)} Didn't Fit in the Card Tray and Were Removed`]
          : []),
      ].join('\n'),
      { undo: true }
    );
  };

  const setDrag = (next: Drag | null) => {
    dragRef.current = next;
    setDragState(next);
  };
  const drag = dragState && dragState.order === orderOf(list) ? dragState : null;

  const move = (from: number, to: number) => {
    const tier = list.tiers[from];
    if (!tier || from === to || to < 0 || to >= count) return;
    onChange((l) => moveTier(l, from, to));
    const name = oneLine(tier.name) || `Tier ${from + 1}`;
    setMoveNews((old) => ({ n: (old?.n ?? 0) + 1, text: `${name}, place ${to + 1} of ${count}` }));
  };

  const recordRows = () => {
    dropped.current = new Map(
      list.tiers.flatMap((t, i) => {
        const row = rowRefs.current[i];
        return row ? [[t.id, row.getBoundingClientRect().top] as const] : [];
      })
    );
  };

  // Escape puts a dragged tier back
  const onEscape = React.useEffectEvent((e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !dragRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    recordRows();
    setDrag(null);
  });
  const dragging = !!drag;
  React.useEffect(() => {
    if (!dragging) return;
    const onKey = (e: KeyboardEvent) => onEscape(e);
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [dragging]);

  // Rows glide from where they were drawn as a drag ended into their places
  React.useLayoutEffect(() => {
    const keyed = movedTo.current;
    if (keyed !== null && list.tiers[keyed]) {
      movedTo.current = null;
      handleRefs.current[keyed]?.focus();
    }
    const drop = dropped.current;
    dropped.current = null;
    if (!drop || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const easing =
      getComputedStyle(document.body).getPropertyValue('--ease-spring').trim() || 'ease-out';
    const duration = readDuration('--duration-move');
    list.tiers.forEach((t, i) => {
      const row = rowRefs.current[i];
      const top = drop.get(t.id);
      if (!row || top === undefined) return;
      const from = top - row.getBoundingClientRect().top;
      if (Math.abs(from) >= 1) glide(row, from, duration, easing);
    });
  });

  const startDrag = (e: React.PointerEvent<HTMLButtonElement>, index: number) => {
    if (e.button !== 0 || count <= 1 || dragRef.current) return;
    // No text selection or scrolling, but the handle still takes focus for the arrow keys
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    const rows = list.tiers.map((_, i) => rowRefs.current[i]);
    if (!rows.every((row): row is HTMLDivElement => !!row)) return;
    // A glide under way would throw off the measuring
    rows.forEach((row) => row.getAnimations().forEach((a) => a.cancel()));
    e.currentTarget.setPointerCapture(e.pointerId);
    const rects = rows.map((row) => row.getBoundingClientRect());
    const heights = rects.map((r) => r.height);
    const gap = rowsRef.current ? parseFloat(getComputedStyle(rowsRef.current).rowGap) || 0 : 0;
    setDrag({
      index,
      id: list.tiers[index].id,
      order: orderOf(list),
      pointerId: e.pointerId,
      startY: e.clientY,
      dy: 0,
      target: index,
      tops: rects.map((r) => r.top),
      heights,
      shift: heights[index] + gap,
    });
  };

  const moveDrag = (e: React.PointerEvent) => {
    const current = dragRef.current;
    if (!current || e.pointerId !== current.pointerId) return;
    if (!drag) {
      setDrag(null);
      return;
    }
    const last = count - 1;
    const min = drag.tops[0] - drag.tops[drag.index];
    const max =
      drag.tops[last] + drag.heights[last] - drag.heights[drag.index] - drag.tops[drag.index];
    const dy = Math.min(max, Math.max(min, e.clientY - drag.startY));
    setDrag({ ...drag, dy, target: dropIndex(drag, dy) });
  };

  const endDrag = (e: React.PointerEvent, cancelled = false) => {
    const current = dragRef.current;
    if (!current || e.pointerId !== current.pointerId) return;
    if (drag) recordRows();
    setDrag(null);
    if (drag && !cancelled) move(drag.index, drag.target);
  };

  // The dragged row under the pointer, and the rows it has passed a row's room back
  const offset = (i: number) => {
    if (!drag) return 0;
    if (i === drag.index) return drag.dy;
    if (drag.index < i && i <= drag.target) return -drag.shift;
    if (drag.target <= i && i < drag.index) return drag.shift;
    return 0;
  };

  const updateTier = (index: number, change: Partial<Tier>) =>
    onChange((l) => ({
      ...l,
      tiers: l.tiers.map((t, i) => (i === index ? { ...t, ...change } : t)),
    }));

  return (
    <>
      <div className="flex flex-col gap-3">
        <h3 className="tierbinder-heading">Tiers</h3>
        <span id={hintId} className="sr-only">
          Shift+Enter for a new line
        </span>
        <span id={moveHintId} className="sr-only">
          Drag, or press the up and down arrow keys, to move it
        </span>
        {/* Kept on the page: screen readers read what's added to a live region, not one
            that arrives with its words */}
        <span aria-live="polite" className="sr-only">
          {moveNews && <span key={moveNews.n}>{moveNews.text}</span>}
        </span>
        <div ref={rowsRef} className={styles.rows} data-dragging={drag ? '' : undefined}>
          {list.tiers.map((tier, i) => (
            <div
              key={tier.id}
              ref={(el) => {
                rowRefs.current[i] = el;
              }}
              className={`flex gap-3 items-start ${styles.row}`}
              data-dragged={drag?.index === i ? '' : undefined}
              style={drag ? { transform: `translateY(${offset(i)}px)` } : undefined}
            >
              <Button
                ref={(el) => {
                  handleRefs.current[i] = el;
                }}
                variant="quiet"
                className={styles.handle}
                disabled={count <= 1}
                aria-label={`Move tier ${i + 1}${oneLine(tier.name) ? `: ${oneLine(tier.name)}` : ''}`}
                aria-describedby={moveHintId}
                title={
                  count <= 1
                    ? 'Add another tier to reorder them'
                    : 'Drag to move tier, or use the up and down arrow keys'
                }
                onPointerDown={(e) => startDrag(e, i)}
                onPointerMove={moveDrag}
                onPointerUp={(e) => endDrag(e)}
                onPointerCancel={(e) => endDrag(e, true)}
                onLostPointerCapture={(e) => endDrag(e, true)}
                onKeyDown={(e) => {
                  const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : null;
                  if (to === null || drag) return;
                  e.preventDefault();
                  if (to < 0 || to >= count) return;
                  movedTo.current = to;
                  move(i, to);
                }}
              >
                <span aria-hidden className={styles.handleIcon} />
              </Button>
              <div className={styles.swatch}>
                <ColorField
                  label={`${tier.name.replace(/\s+/g, ' ')} color`}
                  value={tier.color}
                  onChange={(color) => updateTier(i, { color })}
                />
              </div>
              {/* Lines don't wrap in it, so it shows them as the label breaks them */}
              <textarea
                ref={(el) => {
                  tierNameRefs.current[i] = el;
                }}
                aria-label={`Tier ${i + 1} name`}
                aria-describedby={hintId}
                title="Shift+Enter for a new line"
                rows={tier.name.split('\n').length}
                style={{ '--rows': tier.name.split('\n').length } as React.CSSProperties}
                wrap="off"
                spellCheck={false}
                className={`tierbinder-field ${styles.name} flex-1 min-w-0`}
                value={tier.name}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) e.preventDefault();
                }}
                onChange={(e) => updateTier(i, { name: e.target.value })}
              />
              <Button
                ref={(el) => {
                  removeRefs.current[i] = el;
                }}
                variant="quiet"
                className={styles.remove}
                disabled={count <= MIN_TIERS}
                aria-label={`Remove tier ${i + 1}${tier.name.trim() ? `: ${tier.name.replace(/\s+/g, ' ').trim()}` : ''}`}
                title={count <= MIN_TIERS ? 'A tier list needs at least one tier' : 'Remove tier'}
                // A double click's second click would land on the tier that took its place
                onClick={(e) => {
                  if (e.detail <= 1) remove(i);
                }}
              >
                <span aria-hidden className={styles.removeIcon} />
              </Button>
            </div>
          ))}
        </div>
        <Button
          ref={addRef}
          variant="secondary"
          size="large"
          disabled={count >= MAX_TIERS}
          title={count >= MAX_TIERS ? `${MAX_TIERS} tiers at most` : undefined}
          className="self-start"
          onClick={() => {
            focusNext.current = { added: true };
            onChange((l) => addTier(l) ?? l);
          }}
        >
          Add Tier
        </Button>
      </div>
    </>
  );
});

const LABEL_WIDTH_OPTIONS = LABEL_WIDTHS.map((value, i) => ({
  value,
  short: LABEL_WIDTH_NAMES[i],
  label: `${LABEL_WIDTH_NAMES[i]}: ${value} pixels wide`,
}));

export const TierListBoardSettings = React.memo(function TierListBoardSettings({
  graphic: list,
  onChange,
}: SettingsProps<TierList>) {
  return (
    <>
      <div className="tierbinder-pair">
        <ColorField
          name="Background"
          label="Background color"
          value={list.background}
          onChange={(background) => onChange((l) => ({ ...l, background }))}
        />
        <ColorField
          name="Tier Dividers"
          label="Tier dividers color"
          value={list.border}
          onChange={(border) => onChange((l) => ({ ...l, border }))}
        />
      </div>
      <Segmented
        label="Label Width"
        value={list.labelWidth}
        options={LABEL_WIDTH_OPTIONS}
        onChange={(labelWidth) => onChange((l) => ({ ...l, labelWidth }))}
      />
      <Toggle
        checked={list.tierCardBorders}
        onChange={(tierCardBorders) => onChange((l) => ({ ...l, tierCardBorders }))}
      >
        Tier Card Borders
      </Toggle>
    </>
  );
});
