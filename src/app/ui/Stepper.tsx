'use client';

import React from 'react';
import Button from './Button';
import styles from './Stepper.module.css';

// A setting that's a small whole number, changed one at a time

export default function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const id = React.useId();
  // Said on a press alone, not when the limits change the number
  const [said, setSaid] = React.useState('');

  const step = (to: number) => {
    if (to < min || to > max) return;
    setSaid(`${label}: ${to}`);
    onChange(to);
  };

  return (
    <div role="group" aria-labelledby={id} className="tierbinder-prop">
      <span id={id} className="tierbinder-prop-label">
        {label}
      </span>
      <div className={styles.stepper}>
        <Button
          variant="icon"
          aria-label={`Fewer ${label.toLowerCase()}`}
          title={`Fewer ${label.toLowerCase()}`}
          // Not `disabled`, which would drop focus from the button at its limit
          aria-disabled={value <= min}
          onClick={() => step(value - 1)}
        >
          <span aria-hidden className={`${styles.icon} ${styles.minus}`} />
        </Button>
        <span className={styles.value}>{value}</span>
        <Button
          variant="icon"
          aria-label={`More ${label.toLowerCase()}`}
          title={`More ${label.toLowerCase()}`}
          aria-disabled={value >= max}
          onClick={() => step(value + 1)}
        >
          <span aria-hidden className={styles.icon} />
        </Button>
      </div>
      <span role="status" className="sr-only">
        {said}
      </span>
    </div>
  );
}
