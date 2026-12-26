'use client';

import dynamic from 'next/dynamic';
import { Frame, FrameLine } from './Frame';
import type { Game } from './games';
import styles from './Loader.module.css';
import type { Pool } from './pools';

// Browser only: Konva needs a real canvas, and the board loads from localStorage on its
// first render
const Editor = dynamic(() => import('./Editor'), { ssr: false, loading: Loading });

export default function Loader(props: { game: Game; newestPool: Pool | null }) {
  return <Editor {...props} />;
}

// `error`: offline, or a deploy replaced the chunk since the page loaded
function Loading({ error }: { error?: Error | null }) {
  return (
    <Frame>
      {error ? (
        <FrameLine>Couldn&apos;t Load TierBinder; Reload the Page</FrameLine>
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
