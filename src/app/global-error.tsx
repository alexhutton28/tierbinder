'use client';

import './globals.css';

// The last resort, when the root layout itself throws (error.tsx catches the editor's
// errors inside it): the page's own html and body, with a way to reload
export default function GlobalError() {
  return (
    <html lang="en">
      <body className="tierbinder-page grid place-items-center h-dvh bg-(--tb-page) p-4 text-center">
        <div role="alert" className="flex flex-col items-center gap-3">
          <h1 className="tierbinder-heading">Something Went Wrong</h1>
          <button
            type="button"
            className="underline cursor-pointer"
            onClick={() => location.reload()}
          >
            Reload TierBinder
          </button>
        </div>
      </body>
    </html>
  );
}
