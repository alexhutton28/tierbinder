'use client';

import React from 'react';
import styles from './StepSlider.module.css';
import { TOUCH_SLOP } from './pointer';

// A slider that snaps to a few sizes (the search results' thumbnail size), with an icon at
// each end showing the smallest and the largest, as Apple's guidelines draw a slider that
// resizes something. What it changes updates as it's dragged, which shows each size better
// than a name would. A native range input underneath: Tab reaches it, the arrows, Home and
// End step it, and screen readers hear the chosen option's `label` ("Medium"). The end
// icons are a pointer shortcut to the smallest and largest sizes (not Tab stops, hidden
// from screen readers: the arrows already get there).

export default function StepSlider<T extends string>({
  label,
  value,
  options,
  onChange,
  startIcon,
  endIcon,
}: {
  // Names the slider for screen readers, and starts its tooltip ("Thumbnail size: Medium")
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  // 16px SVGs in public/, drawn in the text color: the smallest size and the largest
  startIcon: string;
  endIcon: string;
}) {
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  // On touch screens a finger anywhere on the track picks the size under it: iOS only drags
  // a range input by its knob, which is hard to land on, and ignores taps on the track. A
  // tap picks as the finger lifts, and a drag picks as it goes once it has moved
  // TOUCH_SLOP sideways, so a swipe that scrolls the sidebar (the browser cancels the
  // pointer) changes nothing. Positions map as the native input's do, the knob's center
  // traveling between half a knob in from each end (--knob, StepSlider.module.css), so the
  // two never disagree while both are dragging it. The last size picked is kept in a ref,
  // since a drag's moves can run before the change re-renders.
  const press = React.useRef<{ x: number; dragging: boolean; picked: number } | null>(null);
  const pick = (e: React.PointerEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const box = input.getBoundingClientRect();
    const knob = parseFloat(getComputedStyle(input).getPropertyValue('--knob')) || 0;
    const travel = box.width - knob;
    const share = travel > 0 ? (e.clientX - box.left - knob / 2) / travel : 0;
    const to = Math.round(Math.min(1, Math.max(0, share)) * (options.length - 1));
    if (press.current && to !== press.current.picked) {
      press.current.picked = to;
      onChange(options[to].value);
    }
  };
  const end = (icon: string, to: number) => (
    // A plain element, not a button, so a click never focuses something screen readers
    // can't see
    <span aria-hidden className={styles.endTarget} onClick={() => onChange(options[to].value)}>
      <span className={styles.end} style={{ maskImage: `url('${icon}')` } as React.CSSProperties} />
    </span>
  );
  return (
    <div className={styles.slider} title={`${label}: ${options[index].label}`}>
      {end(startIcon, 0)}
      <span className={styles.rail}>
        <input
          type="range"
          className={styles.range}
          min={0}
          max={options.length - 1}
          step={1}
          value={index}
          aria-label={label}
          aria-valuetext={options[index].label}
          onChange={(e) => onChange(options[Number(e.target.value)].value)}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse') return;
            press.current = { x: e.clientX, dragging: false, picked: index };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const held = press.current;
            if (!held || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            if (!held.dragging && Math.abs(e.clientX - held.x) < TOUCH_SLOP) return;
            held.dragging = true;
            pick(e);
          }}
          onPointerUp={(e) => {
            if (press.current) pick(e);
            press.current = null;
          }}
          onPointerCancel={() => {
            press.current = null;
          }}
        />
      </span>
      {end(endIcon, options.length - 1)}
    </div>
  );
}
