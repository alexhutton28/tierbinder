'use client';

import React from 'react';
import { useAnchored } from './anchored';
import { FOLD_CLEARANCE } from './motion';
import styles from './Credits.module.css';

// What the foot's popup shows: the full credits, or the legal notes
type Note = 'credits' | 'legal';

// The sidebar's foot: one line naming the card source, with an info button right after it
// that opens the full credits, and Legal at the line's end, which opens what TierBinder
// keeps (nothing of anyone's, on a server), the trademark disclaimer and where to report
// a problem. Both open in one popup the line's width, floating like the dropdowns
// (useAnchored); Escape or a press outside closes it.
export default function Credits() {
  const [open, setOpen] = React.useState<Note | null>(null);
  // Stays on screen while it folds closed, as the other popups do, showing what it showed
  const [shown, setShown] = React.useState<Note | null>(null);
  if (open && open !== shown) setShown(open);
  const closing = shown !== null && !open;
  React.useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => setShown(null), FOLD_CLEARANCE);
    return () => clearTimeout(timer);
  }, [closing]);

  const id = React.useId();
  const boxRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const legalRef = React.useRef<HTMLButtonElement>(null);
  const popupRef = React.useRef<HTMLDivElement>(null);
  // Lined up with the whole credits line, so it starts where the line's text does
  useAnchored(shown !== null, boxRef, popupRef, shown);

  // Opening moves focus into the popup, so screen readers read it and Escape closes it
  React.useEffect(() => {
    if (open) popupRef.current?.focus({ preventScroll: true });
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node && boxRef.current?.contains(e.target))) setOpen(null);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open]);

  const tcgdex = (
    <a href="https://tcgdex.dev" target="_blank" rel="noopener noreferrer">
      TCGdex<span className="sr-only"> (opens in a new tab)</span>
    </a>
  );

  return (
    <div
      ref={boxRef}
      className={`${styles.credits} text-caption`}
      // Closes when focus moves on past it, as a disclosure does
      onBlur={(e) => {
        // Only when focus lands somewhere else: Safari doesn't focus a clicked button, so a
        // press on Credits or Legal blurs the popup to nothing, and closing then would have
        // the click open it again (a press outside closes it, above)
        if (e.relatedTarget instanceof Node && !boxRef.current?.contains(e.relatedTarget)) {
          setOpen(null);
        }
      }}
    >
      <span>
        Cards from{' '}
        <span className={styles.source}>
          {tcgdex}
          <button
            ref={buttonRef}
            type="button"
            className={styles.info}
            aria-label="Credits"
            title="Credits"
            aria-expanded={open === 'credits'}
            aria-controls={`${id}-popup`}
            onClick={() => setOpen((o) => (o === 'credits' ? null : 'credits'))}
          >
            <span aria-hidden className={styles.icon} />
          </button>
        </span>
      </span>{' '}
      {/* The space the justified line stretches, putting Legal at its end */}
      <button
        ref={legalRef}
        type="button"
        className={styles.legal}
        aria-expanded={open === 'legal'}
        aria-controls={`${id}-popup`}
        onClick={() => setOpen((o) => (o === 'legal' ? null : 'legal'))}
      >
        Legal
      </button>
      {shown && (
        <div
          ref={popupRef}
          id={`${id}-popup`}
          popover="manual"
          role="dialog"
          tabIndex={-1}
          aria-label={shown === 'credits' ? 'Credits' : 'Legal'}
          onKeyDown={(e) => {
            // Kept from the page's own Escape handling, which would also deselect the card
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setOpen(null);
              (shown === 'credits' ? buttonRef : legalRef).current?.focus();
            }
          }}
          className={`tierbinder-menu dropdown tierbinder-popup tierbinder-anchored text-caption ${styles.popup} ${closing ? 'closing pointer-events-none' : ''}`}
        >
          {shown === 'credits' ? (
            <p>
              Card data and images from {tcgdex}. Images TCGdex doesn&apos;t have yet, and Japanese
              sets not out in English yet, come from{' '}
              <a href="https://www.cardcorpus.com" target="_blank" rel="noopener noreferrer">
                CardCorpus<span className="sr-only"> (opens in a new tab)</span>
              </a>{' '}
              (data under{' '}
              <a
                href="https://creativecommons.org/licenses/by/4.0/"
                target="_blank"
                rel="noopener noreferrer"
              >
                CC BY 4.0<span className="sr-only"> (opens in a new tab)</span>
              </a>
              ). Any images CardCorpus lacks come from{' '}
              <a
                href="https://github.com/PokemonTCG/pokemon-tcg-data"
                target="_blank"
                rel="noopener noreferrer"
              >
                pokemon-tcg-data<span className="sr-only"> (opens in a new tab)</span>
              </a>
              .
            </p>
          ) : (
            <>
              <p>
                Your boards are saved only in this browser, never on a server. A board link carries
                the board inside the link itself, and that part never reaches TierBinder&apos;s
                server.
              </p>
              <p>
                TierBinder counts visits and page speed with Vercel Web Analytics and Speed
                Insights, which use no cookies and don&apos;t identify you.
              </p>
              <p>
                Pokémon is a trademark of Nintendo, Creatures, GAME FREAK and The Pokémon Company.
                TierBinder isn&apos;t affiliated with them.
              </p>
              <p>
                Found a problem or want something taken down?{' '}
                <a
                  href="https://github.com/alexhutton28/tierbinder/issues"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Report it on GitHub<span className="sr-only"> (opens in a new tab)</span>
                </a>
                .
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
