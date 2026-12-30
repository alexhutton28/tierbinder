'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { Frame, FrameLine } from './Frame';
import { boardKindAt, boardPage, gameAt, type Game } from './games';
import styles from './Loader.module.css';
import type { Pool } from './pools';

// Browser only: Konva needs a real canvas, and the board loads from localStorage on its
// first render
const Editor = dynamic(() => import('./Editor'), { ssr: false, loading: Loading });

export default function Loader(props: { game: Game; newestPool: Pool | null }) {
  return <Editor {...props} />;
}

// The page's title, as the editor's h1 says it, so the server's HTML has it for crawlers
function pageHeading(game: Game | undefined, pathname: string) {
  if (!game) return 'TierBinder';
  const kind = boardKindAt(game, pathname);
  return kind ? boardPage(game, kind).title : game.title;
}

// `error`: offline, or a deploy replaced the chunk since the page loaded
function Loading({ error }: { error?: Error | null }) {
  // next/dynamic gives this none of the editor's props
  const pathname = usePathname();
  const game = gameAt(pathname);
  return (
    <Frame game={game}>
      <h1 className="sr-only">{pageHeading(game, pathname)}</h1>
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
