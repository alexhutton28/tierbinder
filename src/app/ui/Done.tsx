import type { ReactNode } from 'react';
import styles from './Done.module.css';

// A button's words once what it started has worked: a check drawing itself in and
// "Copied" in place of "Copy Image", for DONE_SHOWN. Both are laid out in one cell, so the
// button keeps the wider one's width; the one not showing is hidden from screen readers.
export const DONE_SHOWN = 1500;

export default function Done({
  done,
  label,
  children,
}: {
  done: boolean;
  // What it did, as in "Copied"
  label: string;
  children: ReactNode;
}) {
  return (
    <span className={styles.stack}>
      <span className={styles.layer} data-shown={!done || undefined}>
        {children}
      </span>
      <span className={styles.layer} data-shown={done || undefined}>
        {/* Remounted each time, so the check draws in again */}
        <svg
          key={String(done)}
          aria-hidden
          className={styles.check}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="20 6 9 17 4 12" pathLength={1} />
        </svg>
        {label}
      </span>
    </span>
  );
}
