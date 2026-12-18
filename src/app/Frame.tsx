import Image from 'next/image';
import type { ReactNode } from 'react';
import styles from './Frame.module.css';

// The logo as the editor's top bar draws it (tierbinder-logo.svg, 129×28, at 25px tall)
const LOGO_HEIGHT = 25;
const LOGO_WIDTH = (129 * LOGO_HEIGHT) / 28;

// The editor's frame (the top bar with the logo, the sidebar and the workspace), with
// something in the workspace: the loading board (Loader.tsx), or a message (error.tsx,
// not-found.tsx)
export function Frame({ children }: { children: ReactNode }) {
  return (
    <div className={`tierbinder-page ${styles.page}`}>
      <div className={styles.top}>
        <Image
          src="/tierbinder-logo.svg"
          alt="TierBinder"
          width={LOGO_WIDTH}
          height={LOGO_HEIGHT}
        />
      </div>
      <div className={styles.side} />
      <div className={styles.workspace}>{children}</div>
    </div>
  );
}

// A message in the frame's workspace: a heading, a line under it, and its buttons or
// link. An alert (errors) has screen readers read the heading and line at once, not the
// buttons; the 404 has none.
export function FrameMessage({
  title,
  children,
  actions,
  alert = false,
}: {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  alert?: boolean;
}) {
  return (
    <div className={styles.message}>
      <div role={alert ? 'alert' : undefined} className="contents">
        <h1 className="tierbinder-heading">{title}</h1>
        {children && <p className={styles.line}>{children}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}

// A failure on its own, in the message's muted style (the editor's code not loading)
export function FrameLine({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className={styles.line}>
      {children}
    </p>
  );
}
