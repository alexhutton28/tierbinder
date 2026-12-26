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

// Screen readers read the heading and line at once, but not the buttons
export function FrameMessage({
  title,
  children,
  actions,
}: {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className={styles.message}>
      <div role="alert" className="contents">
        <h1 className="tierbinder-heading">{title}</h1>
        {children && <p className={styles.line}>{children}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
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
