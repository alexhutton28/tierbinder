'use client';

import { useEffect } from 'react';
import { Frame, FrameMessage } from './Frame';
import Button from './ui/Button';

const STORAGE_KEY = 'tierbinder-doc';
const BACKUP_KEY = 'tierbinder-doc-backup';

// If the saved board is what breaks the editor, every reload would break again, so Start a
// New Board sets it aside under BACKUP_KEY (docs/notes/saving.md)
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const startNew = () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      // A backup already there is kept: after one new board, the saved document is that new
      // board, and backing it up again would replace the board that broke
      if (saved !== null && localStorage.getItem(BACKUP_KEY) === null) {
        localStorage.setItem(BACKUP_KEY, saved);
      }
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage blocked: the page couldn't have read a board either, so reloading is enough
    }
    location.reload();
  };

  return (
    <Frame>
      <FrameMessage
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
      </FrameMessage>
    </Frame>
  );
}
