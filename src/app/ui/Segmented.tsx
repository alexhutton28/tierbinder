'use client';

import React from 'react';
import styles from './Segmented.module.css';

// A segmented control, for a setting with a few named choices (a tier list's Label Width:
// Narrow, Medium and Wide): a setting (.tierbinder-prop), its label over the segments,
// joined in one box in the fields' colors spanning the room it's given, the chosen one lit.
// Native radio buttons underneath, so Tab reaches the group once, the arrows move the
// choice, and screen readers hear each choice's full `label` ("Large: 170 pixels wide")
// rather than its `short` one. `compact`: the segments alone, without the row, `label`
// naming the group for screen readers only (the color picker's views, with `small`). The
// chosen one's fill is one block under the segments that springs to a new choice, as the
// main nav's block does (RadioBar): measured from the chosen segment, so it sizes to its
// words; until it's measured, the chosen segment fills itself.

type Block = { left: number; width: number; animate: boolean };

export default function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  compact = false,
  small = false,
}: {
  label: string;
  value: T;
  // `icon`: a 16px SVG in public/, drawn in the text color, in place of the words (the
  // color picker's views), its label the tooltip and what screen readers hear
  options: readonly { value: T; label: string; short?: string; icon?: string }[];
  onChange: (value: T) => void;
  compact?: boolean;
  // Smaller and quieter, with no box around the segments: a compact switch beside a
  // caption (the color picker's views)
  small?: boolean;
}) {
  const id = React.useId();
  const groupRef = React.useRef<HTMLDivElement>(null);
  const [block, setBlock] = React.useState<Block | null>(null);
  const shown = React.useRef(value);
  const index = options.findIndex((option) => option.value === value);

  React.useLayoutEffect(() => {
    const group = groupRef.current;
    const chosen = group?.querySelectorAll<HTMLElement>(`.${styles.option}`)[index];
    if (!group || !chosen) {
      setBlock(null);
      return;
    }
    const measure = (animate: boolean) => {
      const left = chosen.offsetLeft;
      const width = chosen.offsetWidth;
      // In a hidden tab it has no size yet: the chosen segment fills itself until it shows
      if (!width) {
        setBlock(null);
        return;
      }
      setBlock((old) =>
        old && old.left === left && old.width === width ? old : { left, width, animate }
      );
    };
    // A new choice slides; the first placement and resizes don't
    measure(shown.current !== value);
    shown.current = value;
    const observer = new ResizeObserver(() => measure(false));
    observer.observe(group);
    observer.observe(chosen);
    return () => observer.disconnect();
  }, [index, value]);

  const group = (
    <div
      ref={groupRef}
      data-sliding={block ? '' : undefined}
      role="radiogroup"
      aria-labelledby={compact ? undefined : `${id}-label`}
      aria-label={compact ? label : undefined}
      className={`${styles.group} ${small ? styles.small : ''}`}
    >
      {block && (
        <span
          aria-hidden
          className={styles.block}
          style={{
            left: block.left,
            width: block.width,
            transition: block.animate ? undefined : 'none',
          }}
        />
      )}
      {options.map((option) => (
        <label key={option.value} className={styles.option} title={option.label}>
          <input
            type="radio"
            name={id}
            className="sr-only"
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          {option.icon ? (
            <span
              aria-hidden
              className={styles.icon}
              style={{ maskImage: `url('${option.icon}')` } as React.CSSProperties}
            />
          ) : (
            <span aria-hidden>{option.short ?? option.label}</span>
          )}
          <span className="sr-only">{option.label}</span>
        </label>
      ))}
    </div>
  );
  if (compact) return group;
  return (
    <div className="tierbinder-prop">
      <span id={`${id}-label`} className="tierbinder-prop-label">
        {label}
      </span>
      {group}
    </div>
  );
}
