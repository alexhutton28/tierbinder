'use client';

import React from 'react';
import styles from './StepSlider.module.css';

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
  // On touch screens a finger anywhere on the track picks the size under it and drags from
  // there: iOS only drags a range input by its knob, which is hard to land on, and doesn't
  // move it on a tap
  const pick = (e: React.PointerEvent<HTMLInputElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    const to = Math.round(share * (options.length - 1));
    if (to !== index) onChange(options[to].value);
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
          pick(e);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e);
        }}
      />
      {end(endIcon, options.length - 1)}
    </div>
  );
}
