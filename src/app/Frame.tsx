import type { ReactNode } from 'react';
import styles from './Frame.module.css';
import { Logo } from './ui/Logo';

export function Frame({ children }: { children: ReactNode }) {
  return (
    <div className={`tierbinder-page text-body ${styles.page}`}>
      <div className={styles.top}>
        <Logo />
      </div>
      <div className={styles.side} />
      <div className={styles.workspace}>{children}</div>
    </div>
  );
}

export function FrameLine({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className={styles.line}>
      {children}
    </p>
  );
}
