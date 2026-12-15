'use client';

import './globals.css';
import Button from './ui/Button';

// The last resort, when the root layout itself throws (error.tsx catches the editor's
// errors inside it): the page's own html and body, with a way to reload. It has no
// layout, so no Figtree: the controls' system-ui fallback
export default function GlobalError() {
  return (
    <html lang="en">
      <body className="tierbinder-page grid place-items-center h-dvh bg-(--tb-page) p-4 text-center">
        <div role="alert" className="flex flex-col items-center gap-3">
          <h1 className="tierbinder-heading">Something Went Wrong</h1>
          <Button size="large" variant="primary" onClick={() => location.reload()}>
            Reload TierBinder
          </Button>
        </div>
      </body>
    </html>
  );
}
