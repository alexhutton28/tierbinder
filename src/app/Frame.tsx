import type { ReactNode } from 'react';
import styles from './Frame.module.css';
import type { Game } from './games';
import GameBadge from './ui/GameBadge';
import { Logo } from './ui/Logo';

export function Frame({ game, children }: { game?: Game; children: ReactNode }) {
  return (
    <div className={`tierbinder-page text-body ${styles.page}`}>
      <div className={styles.top}>
        <Logo />
        {game && (
          <div className="ms-auto">
            <GameBadge game={game} />
          </div>
        )}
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
