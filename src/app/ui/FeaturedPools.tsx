'use client';

import React from 'react';
import { CARD_HEIGHT, CARD_WIDTH } from '../canvas/size';
import { CARD_IMAGE_CORS, proxied, resultKey, type CardItem, type CardResult } from '../cards';
import styles from '../Editor.module.css';
import type { GraphicKind } from '../graphics';
import { FEATURED_POOLS, POOL_PREVIEW_CARDS, type Pool } from '../pools';

const ACTIONS = {
  filter: { label: 'Filter', aria: 'filter search to this set' },
  add: { label: 'Add to Card Tray', aria: 'add to card tray' },
  remove: { label: 'Remove From Card Tray', aria: 'remove from card tray' },
} as const;

const preloaded = new Set<string>();

// So a pool's cards past its preview fly showing their own picture rather than an empty one
function preload(pool: Pool) {
  if (pool.filter || preloaded.has(pool.name)) return;
  preloaded.add(pool.name);
  for (const card of pool.cards.slice(POOL_PREVIEW_CARDS)) {
    const img = new window.Image();
    img.crossOrigin = CARD_IMAGE_CORS;
    img.src = card.thumb;
  }
}

// Each board has its own tray
export const poolAddsKey = (kind: GraphicKind, pool: Pool) => `${kind} ${pool.name}`;

// By name, the cards each pool added last, while every one of them is still in the showing
// tray and none is flying in: clicking the pool again then takes them back out. A hook of
// its own, since in the editor the compiler makes it anew every render.
export function usePoolsInTray(
  adds: Record<string, string[]>,
  kind: GraphicKind,
  // Null while the tray is hidden
  tray: CardItem[] | null,
  flying: ReadonlySet<string>
): ReadonlyMap<string, string[]> {
  return React.useMemo(() => {
    const inTray = new Set(tray?.map((i) => i.id));
    return new Map(
      FEATURED_POOLS.flatMap((pool) => {
        const ids = adds[poolAddsKey(kind, pool)];
        if (pool.filter || !ids?.length || flying.has(pool.name)) return [];
        return ids.every((id) => inTray.has(id)) ? [[pool.name, ids] as const] : [];
      })
    );
  }, [adds, kind, tray, flying]);
}

export default React.memo(function FeaturedPools({
  failed,
  inTray,
  onPick,
  onBroken,
}: {
  // The `resultKey`s of cards whose image won't load
  failed: ReadonlySet<string>;
  // From usePoolsInTray
  inTray: ReadonlyMap<string, string[]>;
  // `button` holds the thumbnails the cards fly from
  onPick: (pool: Pool, button: HTMLElement) => void;
  onBroken: (card: CardResult) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="tierbinder-heading">Featured Card Pools</h3>
      {FEATURED_POOLS.map((pool) => {
        const action = pool.filter ? 'filter' : inTray.has(pool.name) ? 'remove' : 'add';
        const preview = pool.cards
          .filter((card) => !failed.has(resultKey(card)))
          .slice(0, POOL_PREVIEW_CARDS);
        return (
          <button
            key={pool.name}
            type="button"
            className={styles.pool}
            aria-label={`${pool.name}: ${ACTIONS[action].aria}`}
            onPointerEnter={() => preload(pool)}
            onFocus={() => preload(pool)}
            onClick={(e) => {
              // A double click's second click would take straight back what its first added
              // (under reduced motion nothing flies to wait for)
              if (e.detail > 1 && !pool.filter) return;
              onPick(pool, e.currentTarget);
            }}
          >
            <span className={`${styles.poolName} text-caption`}>
              <span className="font-semibold">{pool.name}</span>
              <span className={styles.poolAction} aria-hidden>
                <span className={styles.poolIcon} data-action={action} />
                {ACTIONS[action].label}
              </span>
            </span>
            {/* A fixed number of columns, so every pool's cards are the same size */}
            <span
              className={styles.poolCards}
              style={
                {
                  '--pool-columns': POOL_PREVIEW_CARDS,
                  '--card-ratio': `${CARD_WIDTH} / ${CARD_HEIGHT}`,
                } as React.CSSProperties
              }
            >
              {preview.map((card) => (
                // eslint-disable-next-line @next/next/no-img-element -- remote thumbnails, as in the results
                <img
                  key={resultKey(card)}
                  src={card.thumb}
                  crossOrigin={CARD_IMAGE_CORS}
                  alt={`${card.name} (${card.set} ${card.number})`}
                  title={`${card.name} (${card.set} ${card.number})`}
                  className={styles.poolCard}
                  onLoad={(e) => {
                    e.currentTarget.dataset.loaded = '';
                  }}
                  loading="lazy"
                  draggable={false}
                  // A long press shows no image menu (Android's "Download image"): the pool
                  // is a button. A mouse's right-click keeps the browser's.
                  onContextMenu={(e) => {
                    const { pointerType } = e.nativeEvent as PointerEvent;
                    if (pointerType && pointerType !== 'mouse') e.preventDefault();
                  }}
                  // The CDN occasionally fails a load; retry once through the proxy, and if
                  // that fails too, a placeholder takes its place
                  onError={(e) => {
                    const proxy = proxied(card.thumb);
                    if (!e.currentTarget.src.endsWith(proxy)) e.currentTarget.src = proxy;
                    else onBroken(card);
                  }}
                />
              ))}
              {Array.from({ length: POOL_PREVIEW_CARDS - preview.length }, (_, i) => (
                <span key={`empty-${i}`} className={styles.poolCard} aria-hidden />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
});
