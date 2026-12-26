'use client';

import { useEffect } from 'react';
import { gameAt } from './games';
import MessagePage from './MessagePage';
import Button from './ui/Button';

function startNew() {
  const game = gameAt(location.pathname);
  // A page with no board of its own mustn't set a game's aside
  if (game) setAside(game.storageKey);
  location.reload();
}

function setAside(storageKey: string) {
  const backupKey = `${storageKey}-backup`;
  try {
    const saved = localStorage.getItem(storageKey);
    // A backup already there is kept: after one new board, the saved document is that new
    // board, and backing it up again would replace the board that broke
    if (saved !== null && localStorage.getItem(backupKey) === null) {
      localStorage.setItem(backupKey, saved);
    }
    localStorage.removeItem(storageKey);
  } catch {
    // Storage blocked: the page couldn't have read a board either, so reloading is enough
  }
}

// If the saved board is what breaks the editor, every reload would break again, so Start a
// New Board sets it aside as a backup (docs/notes/saving.md)
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <MessagePage
      alert
      title="Something Went Wrong"
      actions={
        <>
          <Button size="large" onClick={startNew}>
            Start a New Board
          </Button>
          {/* The editor that had focus is gone */}
          <Button size="large" variant="primary" onClick={() => retry()} autoFocus>
            Try Again
          </Button>
        </>
      }
    >
      If it keeps happening, start a new board. Your current board is saved as a backup on this
      device.
    </MessagePage>
  );
}
