'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import type { ReactNode } from 'react';
import styles from './Loader.module.css';

// TierBinder runs only in the browser: Konva needs a real canvas, and the board loads
// from localStorage on its first render. Until its code arrives, the page shows the
// editor's frame: the top bar with the logo, the sidebar, and a shimmering 16:9 board.
const Editor = dynamic(() => import('./Editor'), { ssr: false, loading: Loading });

export default function Loader() {
  return <Editor />;
}

// Shown while the editor's code loads, and if it fails (offline, or a deploy since the page
// loaded), saying so instead of loading forever
function Loading({ error }: { error?: Error | null }) {
  return (
    <Frame>
      {error ? (
        <p role="alert" className={styles.line}>
          Couldn&apos;t Load TierBinder; Reload the Page
        </p>
      ) : (
        <>
          <div className={styles.board} />
          <p role="status" className="sr-only">
            Loading…
          </p>
        </>
      )}
    </Frame>
  );
}

// The editor's frame (the top bar with the logo, the sidebar and the workspace), with
// something in the workspace: the loading board, or a message (error.tsx, not-found.tsx)
export function Frame({ children }: { children: ReactNode }) {
  return (
    <div className={`tierbinder-page ${styles.page}`}>
      <div className={styles.top}>
        <Image src="/tierbinder-combined-dark.svg" alt="TierBinder" width={114} height={25} />
      </div>
      <div className={styles.side} />
      <div className={styles.workspace}>{children}</div>
    </div>
  );
}

// A message in the frame's workspace: a heading, a line under it, and its buttons or link
// (role: alert for errors, so screen readers read it at once; none for the 404)
export function FrameMessage({
  title,
  children,
  actions,
  role,
}: {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  role?: 'alert';
}) {
  return (
    <div role={role} className={styles.message}>
      <h1 className="tierbinder-heading">{title}</h1>
      {children && <p className={styles.line}>{children}</p>}
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}
