'use client';

import { useEffect } from 'react';
import { figtree } from './fonts';
import './globals.css';
import Button from './ui/Button';

// The last resort, when the root layout itself throws (error.tsx catches the editor's
// errors inside it): the page's own html and body, with a way to reload
export default function GlobalError({ error }: { error: unknown }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <head>
        <title>TierBinder</title>
      </head>
      <body className={`${figtree.variable} tierbinder-page antialiased bg-(--tb-page)`}>
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-3 h-dvh p-4 text-center"
        >
          <h1 className="tierbinder-heading">Something Went Wrong</h1>
          <Button size="large" variant="primary" onClick={() => location.reload()} autoFocus>
            Reload TierBinder
          </Button>
        </div>
      </body>
    </html>
  );
}
