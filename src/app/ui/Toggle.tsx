'use client';

import type React from 'react';
import styles from './Toggle.module.css';

// For a setting; Checkbox is for picking from a list. As a section's `heading` it turns the
// whole section on or off.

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
