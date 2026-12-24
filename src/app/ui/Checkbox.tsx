'use client';

import React from 'react';
import { PETREL_950, darkReadsBetter } from '../color';
import styles from './Checkbox.module.css';

// `check` defaults to whichever of white and Petrel 950 reads better on `color`

export default function Checkbox({
  checked,
  onChange,
  disabled,
  color,
  check,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  color?: string;
  check?: 'light' | 'dark';
  children: React.ReactNode;
}) {
  const mark = check ?? (!color || darkReadsBetter(color, PETREL_950) ? 'dark' : 'light');
  return (
    <label className={styles.row} data-disabled={disabled || undefined}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        className={styles.box}
        data-check={mark}
        style={color ? ({ '--tick': color } as React.CSSProperties) : undefined}
        onChange={(e) => onChange(e.target.checked)}
      />
      {children}
    </label>
  );
}
