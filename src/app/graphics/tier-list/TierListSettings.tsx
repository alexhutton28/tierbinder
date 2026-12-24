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

// The tier list's part of the Customize tab: the Tiers section (tier colors and names,
// moving tiers by their handles, removing and adding tiers), and in the Style section its label width, background,
// dividers and tier card borders. Double-clicking a tier label focuses its name
// (`tier:<index>`).

const plural = (count: number) => `${count} ${count === 1 ? 'Card' : 'Cards'}`;

// A tier's name on one line, for what screen readers hear and tooltips
const oneLine = (name: string) => name.replace(/\s+/g, ' ').trim();

// A tier being dragged by its handle: where it started, how far the pointer has moved
// it, and where it would land, from the rows' places measured as the drag began
type Drag = {
  index: number;
  id: string;
  // The tiers' ids in order as it began: any change (an undo, a tier added or removed)
  // ends it, since the rows it measured have moved
  order: string;
  pointerId: number;
  startY: number;
  dy: number;
  target: number;
  // Each row's top and height on the page, and the room a row takes (its height and the
  // gap after it), which the rows it passes slide by
  tops: number[];
  heights: number[];
  shift: number;
};

// Where a dragged tier lands: the row whose middle the dragged row's middle has passed,
// going down or up
const orderOf = (list: TierList) => list.tiers.map((t) => t.id).join(' ');

function dropIndex(drag: Pick<Drag, 'index' | 'tops' | 'heights'>, dy: number) {
  const { index, tops, heights } = drag;
  const middle = tops[index] + heights[index] / 2 + dy;
  return tops.filter((top, i) => i !== index && top + heights[i] / 2 < middle).length;
}

export default function TierListSettings({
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
  // The drag as the pointer handlers last set it, so a second end (letting go, then the
  // capture being lost) or a stale drag never acts twice
  const dragRef = React.useRef<Drag | null>(null);
  const setDrag = (next: Drag | null) => {
    dragRef.current = next;
    setDragState(next);
  };
  // Where each row was drawn as a drag ended (by tier id), so they glide from there into
  // their places: the dropped row from under the pointer, the others from mid-slide
  const dropped = React.useRef<Map<string, number> | null>(null);
  // A tier moved from the keyboard: its new place, whose handle takes focus
  const movedTo = React.useRef<number | null>(null);
  // What screen readers hear once a tier moves ("Solid, place 1 of 4"), counted so the
  // same words twice are still read out
  const [moveNews, setMoveNews] = React.useState<{ n: number; text: string } | null>(null);
  // Where focus goes once the tiers change: a new tier's name, or from a removed tier's
  // button to the one that took its place
  const focusNext = React.useRef<{ added: true } | { removed: number } | null>(null);

  React.useEffect(() => {
    const tier = focus?.key.match(/^tier:(\d+)$/)?.[1];
    if (tier !== undefined) tierNameRefs.current[Number(tier)]?.focus();
  }, [focus]);

  const count = list.tiers.length;
  React.useEffect(() => {
    const next = focusNext.current;
    focusNext.current = null;
    if (!next) return;
    if ('added' in next) {
      // Its name, selected, ready to type over (not on touch screens, where it would
      // bring up the keyboard)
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

  // Its cards go to the card tray, as many as fit; the toast says so, and offers Undo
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

  // A drag ends when the tiers change under it (an undo, or a tier added or removed from
  // the board), since the rows it measured have moved
  const drag = dragState && dragState.order === orderOf(list) ? dragState : null;

  // Moves a tier and says where it went
  const move = (from: number, to: number) => {
    const tier = list.tiers[from];
    if (!tier || from === to || to < 0 || to >= count) return;
    onChange((l) => moveTier(l, from, to));
    const name = oneLine(tier.name) || `Tier ${from + 1}`;
    setMoveNews((old) => ({ n: (old?.n ?? 0) + 1, text: `${name}, place ${to + 1} of ${count}` }));
  };

  // Where every row is drawn now, for the glide after a drag ends
  const recordRows = () => {
    dropped.current = new Map(
      list.tiers.flatMap((t, i) => {
        const row = rowRefs.current[i];
        return row ? [[t.id, row.getBoundingClientRect().top] as const] : [];
      })
    );
  };

  // Escape lets go of a dragged tier where it started
  const dragging = !!drag;
  React.useEffect(() => {
    if (!dragging) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !dragRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      recordRows();
      setDrag(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // Only as a drag starts and ends; the handler reads the drag from its ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragging]);

  // After a drop, the tier glides from where it was let go into its place (at once under
  // reduced motion); after a move from the keyboard, its handle keeps focus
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
      if (Math.abs(from) < 1) return;
      try {
        row.animate([{ transform: `translateY(${from}px)` }, { transform: 'none' }], {
          duration,
          easing,
        });
      } catch {
        // An easing the browser can't read: it's already in place
      }
    });
  });

  // Pressing a handle picks its tier up (the main mouse button, a finger or a pen), the
  // rows measured as they are now
  const startDrag = (e: React.PointerEvent<HTMLButtonElement>, index: number) => {
    if (e.button !== 0 || count <= 1 || dragRef.current) return;
    // Not the browser's own press (it would select text, or scroll on touch), but the
    // handle still takes focus, so the arrow keys work after a click
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    const rows = list.tiers.map((_, i) => rowRefs.current[i]);
    if (!rows.every((row): row is HTMLDivElement => !!row)) return;
    // A glide still under way would hold the rows away from where they're measured
    rows.forEach((row) => row.getAnimations().forEach((a) => a.cancel()));
    e.currentTarget.setPointerCapture(e.pointerId);
    const rects = rows.map((row) => row.getBoundingClientRect());
    const tops = rects.map((r) => r.top);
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
      tops,
      heights,
      shift: heights[index] + gap,
    });
  };

  // It follows the pointer up and down, kept within the list
  const moveDrag = (e: React.PointerEvent) => {
    const current = dragRef.current;
    if (!current || e.pointerId !== current.pointerId) return;
    if (!drag) {
      // The tiers changed under it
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

  // Letting go puts it where it would land; a cancelled press or a lost capture puts it
  // back. It ends once, whichever comes first.
  const endDrag = (e: React.PointerEvent, cancelled = false) => {
    const current = dragRef.current;
    if (!current || e.pointerId !== current.pointerId) return;
    if (drag) recordRows();
    setDrag(null);
    if (drag && !cancelled) move(drag.index, drag.target);
  };

  // How far a row is drawn from its place while a tier is dragged: the dragged one under
  // the pointer, the ones it has passed a row's room toward where it came from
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
    // Sections as the editor lays them out: a heading over its controls
    <>
      <div className="flex flex-col gap-3">
        <h3 className="tierbinder-heading">Tiers</h3>
        <span id={hintId} className="sr-only">
          Shift+Enter for a new line
        </span>
        <span id={moveHintId} className="sr-only">
          Drag, or press the up and down arrow keys, to move it
        </span>
        {/* Kept on the page, so screen readers hear what's added to it */}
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
              {/* Its handle: dragged up or down, or moved a place at a time with the arrow
                keys, keeping focus */}
              <Button
                ref={(el) => {
                  handleRefs.current[i] = el;
                }}
                variant="quiet"
                className={styles.handle}
                disabled={count <= 1}
                aria-label={`Move tier ${i + 1}${oneLine(tier.name) ? `: ${oneLine(tier.name)}` : ''}`}
                aria-describedby={moveHintId}
                title="Drag to move tier"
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
              {/* Shift+Enter starts a new line, the field growing a line at a time; Enter
                alone does nothing. Lines don't wrap in it, so it shows them as the label
                breaks them. */}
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
                // A tier with no name is "Tier 2", as its color is in the picker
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
}

// How wide the tiers' labels are, by name: narrower gives a narrow board's cards more room
// (also set by dragging the labels' edge on the board)
const LABEL_WIDTH_OPTIONS = LABEL_WIDTHS.map((value, i) => ({
  value,
  short: LABEL_WIDTH_NAMES[i],
  // The tooltip and what screen readers hear: what it is, and what it means
  label: `${LABEL_WIDTH_NAMES[i]}: ${value} pixels wide`,
}));

// How it looks, in the editor's Style section: its colors, its label width (the least
// asked for, so after them) and tier card borders
export function TierListBoardSettings({ graphic: list, onChange }: SettingsProps<TierList>) {
  return (
    <>
      {/* Its two colors side by side, as a pair (stacking in a narrow sidebar) */}
      <div className="tierbinder-pair">
        <ColorField
          name="Background"
          label="Background color"
          value={list.background}
          onChange={(background) => onChange((l) => ({ ...l, background }))}
        />
        {/* The lines between tiers, and split cards' divider and edge */}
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
}
