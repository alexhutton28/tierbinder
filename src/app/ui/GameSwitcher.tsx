'use client';

import Link from 'next/link';
import React from 'react';
import { boardPage, GAMES, type Game } from '../games';
import type { GraphicKind } from '../graphics';
import { useAnchored, usePopup } from './anchored';
import GameBadge from './GameBadge';
import styles from './GameSwitcher.module.css';

// Set as a game is picked, so the next page's switcher takes the focus this one's loses
let switched = false;

// The header's game badge as a button, opening a list of the games. Links rather than a menu,
// since each game is a page: they open in a new tab as any link does.
export default function GameSwitcher({
  game,
  kind,
  busy,
  className = '',
}: {
  game: Game;
  // The kind of board showing, which the other games' links open too
  kind: GraphicKind;
  // An import or export is under way, which leaving would lose
  busy: boolean;
  className?: string;
}) {
  const boxRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const listRef = React.useRef<HTMLElement>(null);
  const linkRefs = React.useRef<(HTMLAnchorElement | null)[]>([]);
  const { open, setOpen, shown, closing } = usePopup(boxRef);
  useAnchored(shown, buttonRef, listRef);
  const current = GAMES.findIndex(({ id }) => id === game.id);

  React.useEffect(() => {
    if (switched) buttonRef.current?.focus({ preventScroll: true });
    switched = false;
  }, []);

  React.useEffect(() => {
    if (open) linkRefs.current[current]?.focus();
  }, [open, current]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      const focused = linkRefs.current.findIndex((el) => el === document.activeElement);
      linkRefs.current[(focused + step + GAMES.length) % GAMES.length]?.focus();
    }
    // The page's own Escape would also deselect the card
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  return (
    <div
      ref={boxRef}
      className={`${styles.switcher} ${className}`}
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        disabled={busy}
        aria-expanded={open}
        aria-label={`${game.name}, switch game`}
        title={open ? undefined : busy ? 'Switch game once this finishes' : 'Switch game'}
        className={styles.button}
        onClick={() => setOpen((o) => !o)}
      >
        <GameBadge game={game} labeled={false} />
      </button>
      {shown && (
        <nav
          ref={listRef}
          popover="manual"
          aria-label="Games"
          className={`tierbinder-menu dropdown tierbinder-popup tierbinder-list tierbinder-anchored flex flex-col ${styles.list} ${closing ? 'closing pointer-events-none' : ''}`}
        >
          {GAMES.map((option, i) => (
            <Link
              key={option.id}
              ref={(el) => {
                linkRefs.current[i] = el;
              }}
              href={boardPage(option, kind).path}
              aria-current={i === current ? 'page' : undefined}
              draggable={false}
              className={`tierbinder-option ${styles.option}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                if (i === current) e.preventDefault();
                else switched = true;
                close();
              }}
            >
              <GameBadge game={option} labeled={false} />
              <span className="min-w-0 truncate">{option.name}</span>
              <span aria-hidden className={styles.check} />
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
