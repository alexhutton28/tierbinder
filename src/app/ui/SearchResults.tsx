'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { useStableHandlers } from '../canvas/stableHandlers';
import { CARD_HEIGHT, CARD_WIDTH } from '../canvas/size';
import {
  CARD_IMAGE_CORS,
  loadImage,
  proxied,
  resultKey,
  type CardResult,
  markLoaded,
} from '../cards';
import styles from '../Editor.module.css';
import Button from './Button';
import { holdPress } from './pointer';

// Its own component, given handlers that keep their identity, so typing in the search or
// moving a drag doesn't re-render every tile

export const RESULT_SIZES = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
] as const;
export type ResultSize = (typeof RESULT_SIZES)[number]['value'];

// Enough to fill the results at most sidebar heights
const SKELETON_TILES: Record<ResultSize, number> = { small: 30, medium: 18, large: 12 };

// Shown after the last card while the next ones are fetched
const MORE_TILES: Record<ResultSize, number> = { small: 5, medium: 3, large: 2 };

// Listing whole sets can't put thousands of cards on the page at once. RESULTS_PAGE is
// about 20 rows.
const RESULTS_PAGE = 120;
const RESULTS_LOOKAHEAD = 400;

const DRAG_DISTANCE = 5;

type TileHandlers = {
  onPick: (card: CardResult, tile: HTMLElement) => void;
  onMenu: (card: CardResult, tile: HTMLElement, x: number, y: number) => void;
  onBroken: (card: CardResult) => void;
};

export default React.memo(function SearchResults({
  search,
  shown,
  next,
  stuck,
  searching,
  size,
  scroller,
  onPick,
  onMenu,
  onBroken,
  onDrop,
  onMore,
}: TileHandlers & {
  // A new number for each search, which starts again at one page
  search: number;
  // Those with a picture to show
  shown: CardResult[];
  // The page of cards still to fetch (onMore), null when there are none
  next: number | null;
  // The last try at fetching it failed, so it waits for a press
  stuck: boolean;
  searching: boolean;
  size: ResultSize;
  // What scrolls the results when they don't scroll on their own
  scroller: React.RefObject<HTMLElement | null> | null;
  onDrop: (card: CardResult, clientX: number, clientY: number) => void;
  onMore: () => void;
}) {
  const [limit, setLimit] = React.useState({ of: search, count: RESULTS_PAGE });
  const count = limit.of === search ? limit.count : RESULTS_PAGE;
  const unlisted = count < shown.length;
  const seeksMore = !searching && (unlisted || (next !== null && !stuck));
  const [scrolled, setScrolled] = React.useState(false);
  const listRef = React.useRef<HTMLDivElement>(null);
  const moreRef = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    const end = moreRef.current;
    if (!seeksMore || !end) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        if (unlisted) setLimit({ of: search, count: count + RESULTS_PAGE });
        else onMore();
      },
      {
        root: (scroller ?? listRef).current,
        rootMargin: `0px 0px ${RESULTS_LOOKAHEAD}px`,
      }
    );
    observer.observe(end);
    return () => observer.disconnect();
    // `shown.length` and `next`: a page that arrives without pushing the end out of sight,
    // or with nothing to show, asks for another
  }, [search, count, seeksMore, unlisted, shown.length, next, scroller, onMore]);

  const { ghost, startDrag, justDragged } = useResultDrag(onDrop);
  // One for every tile: a second finger on another result cancels the first's long press
  const cancelHold = React.useRef<(() => void) | null>(null);
  React.useEffect(() => () => cancelHold.current?.(), [search]);
  const tileHandlers = useStableHandlers({
    onPick: (card: CardResult, tile: HTMLElement) => {
      if (!justDragged.current) onPick(card, tile);
    },
    onMenu,
    onBroken,
    onDragStart: startDrag,
    onPress: (press: PointerEvent, onHeld?: () => void) => {
      cancelHold.current?.();
      cancelHold.current = onHeld ? holdPress(press, onHeld) : null;
    },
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
            <span key={i} aria-hidden className={`${styles.resultThumb} tierbinder-face-down`} />
          ))
        ) : (
          <ResultTiles cards={shown} count={count} size={size} {...tileHandlers} />
        )}
        {seeksMore && !unlisted && (
          <>
            {Array.from({ length: MORE_TILES[size] }, (_, i) => (
              <span key={i} aria-hidden className={`${styles.resultThumb} tierbinder-face-down`} />
            ))}
          </>
        )}
        {seeksMore && <span ref={moreRef} aria-hidden className="col-span-full" />}
        {!searching && !unlisted && stuck && (
          <Button
            type="button"
            className="col-span-full"
            onClick={() => {
              // The button goes, so focus moves to the card before it rather than being lost
              const tiles = listRef.current?.querySelectorAll<HTMLElement>('[role=button]');
              tiles?.[tiles.length - 1]?.focus({ preventScroll: true });
              onMore();
            }}
          >
            Load More Cards
          </Button>
        )}
      </div>
      <span aria-hidden className={styles.resultsShade} data-shown={scrolled} />
      {ghost &&
        createPortal(
          // eslint-disable-next-line @next/next/no-img-element -- remote thumbnail, as in the results
          <img
            src={ghost.image.src}
            crossOrigin={CARD_IMAGE_CORS}
            alt=""
            data-loaded={ghost.image.loaded ? '' : undefined}
            onLoad={markLoaded}
            className={`${styles.thumb} tierbinder-face-down fixed z-20 -translate-1/2 object-contain pointer-events-none opacity-80`}
            style={
              {
                '--card-back': ghost.image.back,
                left: ghost.x,
                top: ghost.y,
              } as React.CSSProperties
            }
          />,
          document.body
        )}
    </div>
  );
});

// What the dragged copy, outside the page, needs from the thumbnail
const dragImage = (thumb: HTMLImageElement) => ({
  src: thumb.currentSrc || thumb.src,
  loaded: 'loaded' in thumb.dataset,
  back: getComputedStyle(thumb).getPropertyValue('--card-back'),
});
type DragImage = ReturnType<typeof dragImage>;

function useResultDrag(onDrop: (card: CardResult, clientX: number, clientY: number) => void) {
  type Spot = { card: CardResult; image: DragImage; x: number; y: number };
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
      setGhost({ card: p.card, image: p.image, x: e.clientX, y: e.clientY });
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
  const startDrag = (card: CardResult, thumb: HTMLImageElement, x: number, y: number) => {
    press.current = { card, image: dragImage(thumb), x, y, dragging: false };
  };
  return { ghost, startDrag, justDragged };
}

type AllTileHandlers = TileHandlers & {
  onDragStart: (card: CardResult, thumb: HTMLImageElement, x: number, y: number) => void;
  // Without `onHeld`, only cancels the long press under way
  onPress: (press: PointerEvent, onHeld?: () => void) => void;
};

function ResultTiles({
  cards,
  count,
  size,
  ...handlers
}: AllTileHandlers & { cards: CardResult[]; count: number; size: ResultSize }) {
  const { onPick, onMenu, onBroken, onDragStart, onPress } = handlers;
  return cards
    .slice(0, count)
    .map((card) => (
      <ResultTile
        key={resultKey(card)}
        card={card}
        size={size}
        onPick={onPick}
        onMenu={onMenu}
        onBroken={onBroken}
        onDragStart={onDragStart}
        onPress={onPress}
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
  onPress,
}: AllTileHandlers & { card: CardResult; size: ResultSize }) {
  // The board's image stays sharp at that size
  const src = size === 'large' ? card.image : card.thumb;
  // Set when a long press opened the menu, until the tap it ends with (and Android's own
  // contextmenu for it) is ignored. Some phones fire no click after a long press, so the
  // next press clears it too.
  const held = React.useRef(false);

  return (
    <div
      role="button"
      tabIndex={0}
      title={`${card.set} ${card.number}`}
      className={`${styles.resultTile} cursor-grab select-none flex flex-col items-center`}
      onPointerDown={(e) => {
        held.current = false;
        if (e.pointerType === 'touch') {
          const { currentTarget: tile, clientX, clientY } = e;
          onPress(e.nativeEvent, () => {
            held.current = true;
            onMenu(card, tile, clientX, clientY);
          });
          return;
        }
        onPress(e.nativeEvent);
        if (e.button !== 0) return;
        e.preventDefault();
        // The board draws the full-size image: started now, it's usually there when the
        // card lands. Not on touch, where a press is often the start of a scroll.
        loadImage(card.image).catch(() => {});
        const thumb = e.currentTarget.querySelector('img');
        if (thumb) onDragStart(card, thumb, e.clientX, e.clientY);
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
        // The menu key reports no pointer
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
        // A new size is a new image, face down until it loads
        key={size}
        src={src}
        crossOrigin={CARD_IMAGE_CORS}
        alt={`${card.name} (${card.set} ${card.number})`}
        className={`${styles.resultThumb} tierbinder-face-down object-contain`}
        onLoad={markLoaded}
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
