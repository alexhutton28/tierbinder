'use client';

import { useEffect } from 'react';
import { Frame, FrameMessage } from './Frame';
import Button from './ui/Button';

const STORAGE_KEY = 'tierbinder-doc';
// Where Start a New Board keeps the board it set aside, so it's never lost
const BACKUP_KEY = 'tierbinder-doc-backup';

// Shown when the editor throws while drawing, instead of a blank page. Try Again draws it
// again; if the saved board is what breaks it, every reload would break again, so Start a
// New Board sets the saved document aside under BACKUP_KEY (see docs/notes/saving.md) and
// reloads with a new one.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const startNew = () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      // A backup already there is kept: after one new board, the saved document is that
      // new board, and backing it up again would replace the board that broke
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
            {/* Focused, since the editor that had focus is gone */}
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
