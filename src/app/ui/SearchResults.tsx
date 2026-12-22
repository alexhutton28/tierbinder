'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { useStableHandlers } from '../canvas/stableHandlers';
import { CARD_HEIGHT, CARD_WIDTH } from '../canvas/size';
import { CARD_IMAGE_CORS, loadImage, proxied, type CardResult } from '../cards';
import styles from '../Editor.module.css';
import { holdPress } from './pointer';

// The search results: thumbnails that a click adds, a mouse drags to the board, and a
// right-click or long press opens a menu for. Its own component, given handlers that keep
// their identity, so typing in the search or moving a drag doesn't re-render every tile.

export const RESULT_SIZES = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
] as const;
export type ResultSize = (typeof RESULT_SIZES)[number]['value'];

// Enough placeholders to fill the results at most sidebar heights
const SKELETON_TILES: Record<ResultSize, number> = { small: 30, medium: 18, large: 12 };

// Results drawn at a time (about 20 rows), so listing whole sets can't put thousands of
// cards on the page at once, and how far below the visible end the next page starts drawing
const RESULTS_PAGE = 120;
const RESULTS_LOOKAHEAD = 400;

const DRAG_DISTANCE = 5;

export const resultKey = (card: CardResult) => `${card.set} ${card.number}`;

type TileHandlers = {
  onPick: (card: CardResult, tile: HTMLElement) => void;
  onMenu: (card: CardResult, tile: HTMLElement, x: number, y: number) => void;
  // Its picture wouldn't load, even through the proxy
  onBroken: (card: CardResult) => void;
};

export default function SearchResults({
  results,
  shown,
  searching,
  size,
  scroller,
  onPick,
  onMenu,
  onBroken,
  onDrop,
}: TileHandlers & {
  // The search's results: a new array for each search, which starts again at one page
  results: CardResult[];
  // Those with a picture to show
  shown: CardResult[];
  searching: boolean;
  size: ResultSize;
  // What scrolls the results when they don't scroll on their own
  scroller: React.RefObject<HTMLElement | null> | null;
  onDrop: (card: CardResult, clientX: number, clientY: number) => void;
}) {
  const [limit, setLimit] = React.useState({ of: results, count: RESULTS_PAGE });
  const count = limit.of === results ? limit.count : RESULTS_PAGE;
  const more = !searching && count < shown.length;
  const [scrolled, setScrolled] = React.useState(false);
  const listRef = React.useRef<HTMLDivElement>(null);
  const moreRef = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    const end = moreRef.current;
    if (!more || !end) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setLimit({ of: results, count: count + RESULTS_PAGE });
      },
      {
        root: (scroller ?? listRef).current,
        rootMargin: `0px 0px ${RESULTS_LOOKAHEAD}px`,
      }
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [results, count, more, scroller]);

  const { ghost, startDrag, justDragged } = useResultDrag(onDrop);
  const tileHandlers = useStableHandlers({
    onPick: (card: CardResult, tile: HTMLElement) => {
      if (!justDragged.current) onPick(card, tile);
    },
    onMenu,
    onBroken,
    onDragStart: startDrag,
  });

  return (
    <div className={`${styles.resultsBox} beside:flex-1`} data-size={size}>
      <div
        ref={listRef}
        className={`${styles.results} beside:overflow-y-auto beside:overflow-x-hidden`}
        style={{ '--card-ratio': `${CARD_WIDTH} / ${CARD_HEIGHT}` } as React.CSSProperties}
        data-results
        onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 0)}
      >
        {searching ? (
          Array.from({ length: SKELETON_TILES[size] }, (_, i) => (
            <span key={i} aria-hidden className={styles.resultThumb} />
          ))
        ) : (
          <ResultTiles cards={shown} count={count} size={size} {...tileHandlers} />
        )}
        {more && <span ref={moreRef} aria-hidden className="col-span-full" />}
      </div>
      <span aria-hidden className={styles.resultsShade} data-shown={scrolled} />
      {ghost &&
        createPortal(
          // eslint-disable-next-line @next/next/no-img-element -- remote thumbnail, as in the results
          <img
            src={ghost.card.thumb}
            crossOrigin={CARD_IMAGE_CORS}
            alt=""
            className={`${styles.thumb} fixed z-20 -translate-1/2 object-contain pointer-events-none opacity-80`}
            style={{ left: ghost.x, top: ghost.y }}
          />,
          document.body
        )}
    </div>
  );
}

// Dragging a result with a mouse or pen: a ghost follows the pointer, and Escape cancels
function useResultDrag(onDrop: (card: CardResult, clientX: number, clientY: number) => void) {
  type Spot = { card: CardResult; x: number; y: number };
  const press = React.useRef<(Spot & { dragging: boolean }) | null>(null);
  const [ghost, setGhost] = React.useState<Spot | null>(null);
  // Set from a drag's release until the click that follows it, so the drag doesn't also add
  // the card
  const justDragged = React.useRef(false);
  const drop = React.useEffectEvent(onDrop);
  React.useEffect(() => {
    const end = () => {
      press.current = null;
      setGhost(null);
    };
    const onMove = (e: PointerEvent) => {
      const p = press.current;
      if (!p) return;
      if (!p.dragging && Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_DISTANCE) return;
      p.dragging = true;
      setGhost({ card: p.card, x: e.clientX, y: e.clientY });
    };
    const onUp = (e: PointerEvent) => {
      const p = press.current;
      if (!p) return;
      if (p.dragging) {
        justDragged.current = true;
        setTimeout(() => (justDragged.current = false));
        drop(p.card, e.clientX, e.clientY);
      }
      end();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') end();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', end);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  const startDrag = (card: CardResult, x: number, y: number) => {
    press.current = { card, x, y, dragging: false };
  };
  return { ghost, startDrag, justDragged };
}

type AllTileHandlers = TileHandlers & {
  onDragStart: (card: CardResult, x: number, y: number) => void;
};

function ResultTiles({
  cards,
  count,
  size,
  ...handlers
}: AllTileHandlers & { cards: CardResult[]; count: number; size: ResultSize }) {
  const { onPick, onMenu, onBroken, onDragStart } = handlers;
  return cards
    .slice(0, count)
    .map((card) => (
      <ResultTile
        key={`${card.set}-${card.number}`}
        card={card}
        size={size}
        onPick={onPick}
        onMenu={onMenu}
        onBroken={onBroken}
        onDragStart={onDragStart}
      />
    ));
}

const ResultTile = React.memo(function ResultTile({
  card,
  size,
  onPick,
  onMenu,
  onBroken,
  onDragStart,
}: AllTileHandlers & { card: CardResult; size: ResultSize }) {
  // Large thumbnails load the board's image, which stays sharp at that size
  const src = size === 'large' ? card.image : card.thumb;
  const cancelHold = React.useRef<(() => void) | null>(null);
  // Set when a long press opened the menu, until the tap it ends with (and Android's own
  // contextmenu for it) is ignored
  const held = React.useRef(false);
  React.useEffect(() => () => cancelHold.current?.(), [card]);

  return (
    <div
      role="button"
      tabIndex={0}
      title={`${card.set} ${card.number}`}
      className={`${styles.resultTile} cursor-grab select-none flex flex-col items-center`}
      onPointerDown={(e) => {
        cancelHold.current?.();
        held.current = false;
        if (e.pointerType === 'touch') {
          const { currentTarget: tile, clientX, clientY } = e;
          cancelHold.current = holdPress(e, () => {
            held.current = true;
            onMenu(card, tile, clientX, clientY);
          });
          return;
        }
        if (e.button !== 0) return;
        e.preventDefault();
        // The board draws the full-size image: started now, it's usually there when the card
        // lands. Not on touch, where a press is often the start of a scroll.
        loadImage(card.image).catch(() => {});
        onDragStart(card, e.clientX, e.clientY);
      }}
      onClick={(e) => {
        if (held.current) held.current = false;
        else onPick(card, e.currentTarget);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (held.current) return;
        const tile = e.currentTarget;
        const box = tile.getBoundingClientRect();
        // The menu key reports no pointer: it opens at the result
        onMenu(
          card,
          tile,
          e.clientX || box.left + box.width / 2,
          e.clientY || box.top + box.height / 2
        );
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPick(card, e.currentTarget);
        }
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- remote thumbnails, no optimization needed */}
      <img
        // A new size is a new image, shimmering until it loads
        key={size}
        src={src}
        crossOrigin={CARD_IMAGE_CORS}
        alt={`${card.name} (${card.set} ${card.number})`}
        className={`${styles.resultThumb} object-contain`}
        onLoad={(e) => {
          e.currentTarget.dataset.loaded = '';
        }}
        loading="lazy"
        draggable={false}
        // The CDN occasionally fails a load: retried through the image proxy, then a Large
        // one's small image both ways
        onError={(e) => {
          const img = e.currentTarget;
          const tries = [...new Set([src, card.thumb])].flatMap((url) => [url, proxied(url)]);
          const now = tries.findLastIndex((url) => img.src.endsWith(url));
          if (now < tries.length - 1) img.src = tries[now + 1];
          else onBroken(card);
        }}
      />
    </div>
  );
});
