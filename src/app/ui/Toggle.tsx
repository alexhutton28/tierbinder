'use client';

import type React from 'react';
import styles from './Toggle.module.css';

// A setting that turns something on the board on or off, as a row of its own (no label
// over it, since its words name it): its words, and right after them a pill track in the
// field's color with a round knob that slides across, the track filling in the chosen segment's
// color when on. The whole row is the button; on touch screens it's a full touch
// target. Checkbox stays for picking from a list (the Sets popup).
// As a section's `heading` (one that turns the whole section on or off: the Card Tray's),
// the words are in the heading's style, the switch the same size as a row's, and it's no
// taller than the heading's line in the layout, so the section keeps its spacing.

export default function Toggle({
  ref,
  checked,
  onChange,
  children,
  heading = false,
}: {
  ref?: React.Ref<HTMLButtonElement>;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
  heading?: boolean;
}) {
  const track = (
    <span aria-hidden className={styles.track}>
      <span className={styles.knob} />
    </span>
  );
  return (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={checked}
      className={`${styles.row} ${heading ? styles.heading : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.words}>{children}</span>
      {track}
    </button>
  );
}
