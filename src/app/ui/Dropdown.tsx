'use client';

import React from 'react';
import { useAnchored, usePopup } from './anchored';
import Button from './Button';
import styles from './Dropdown.module.css';
import RatioPill from './RatioPill';
import { CARD_HEIGHT, CARD_WIDTH } from '../canvas/size';

// A labeled dropdown that opens and closes with the card menu's animation, top to
// bottom (.tierbinder-menu.dropdown in globals.css), which a native <select> can't do. Arrow keys move
// through the options, Enter or Space picks one, Escape closes. An option with a color
// shows it as a swatch before its name (the tiers); a hidden label is still the button's
// tooltip. The list floats over the board, in the top layer (useAnchored), so a narrow
// sidebar doesn't clip it. `current` shows something else on the button than any option
// (a mode, as in "Splitting Pikachu"), with no option selected; picking any option ends it.
// `swatchOnly` shows only the chosen option's swatch, in a button as tall as what's beside it
// (the pinned search's Add to on phones), its label and the option's name the tooltip and
// what screen readers hear.

// A swatch of `color`, or `icon` (a 16px SVG in public/, drawn in the text color)
type Look = { color?: string; outlined?: boolean; shape?: 'square' | 'card'; icon?: string };
// What follows an option's name: a shape's ratio as a pill (`ratio`, ui/RatioPill.tsx)
type After = { ratio?: string };

export default function Dropdown<T extends string | number>({
  label,
  hideLabel = false,
  prop = false,
  hint,
  chevron = true,
  value,
  options,
  current,
  onChange,
  variant,
  buttonClassName = '',
  swatchOnly = false,
}: {
  label: string;
  hideLabel?: boolean;
  // A setting (.tierbinder-prop): its label over the dropdown, which spans the room it's
  // given with its chevron at the right, as every Customize setting is (Type, Shape)
  prop?: boolean;
  // A tooltip on its button, also its description for screen readers (Shape's "Best for …")
  hint?: string;
  chevron?: boolean;
  value: T;
  // `outlined` gives the swatch a light stroke; a `card` shape draws it card-shaped
  options: ({ value: T; label: string } & Look & After)[];
  current?: { label: string } & Look;
  onChange: (value: T) => void;
  // Its button's look (a box, by default) and any classes it adds: the color picker's
  // format, a `text` button inside its field
  variant?: React.ComponentProps<typeof Button>['variant'];
  buttonClassName?: string;
  swatchOnly?: boolean;
}) {
  const id = React.useId();
  const labelId = `${id}-label`;
  const boxRef = React.useRef<HTMLDivElement>(null);
  // Stays on screen while it folds closed; a press outside closes it
  const { open, setOpen, shown, closing } = usePopup(boxRef);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const optionRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  useAnchored(shown, buttonRef, listRef);
  const selected = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );

  // Opening focuses the current option
  React.useEffect(() => {
    if (open) optionRefs.current[selected]?.focus();
  }, [open, selected]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const onListKey = (e: React.KeyboardEvent) => {
    const focused = optionRefs.current.findIndex((el) => el === document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : options.length - 1;
      optionRefs.current[(focused + step) % options.length]?.focus();
    }
    // Kept from the page's own Escape handling, which would also deselect the card
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
    if (e.key === 'Tab') setOpen(false);
  };

  return (
    // Shrinks to fit (its button's words cut short with an ellipsis) rather than overflowing
    <div
      className={`min-w-0 ${prop ? 'tierbinder-prop' : swatchOnly ? 'flex' : 'flex gap-3 items-center'}`}
    >
      <span
        id={labelId}
        className={hideLabel || swatchOnly ? 'sr-only' : prop ? 'tierbinder-prop-label' : undefined}
      >
        {label}
      </span>
      <div ref={boxRef} className={`relative min-w-0 ${swatchOnly ? 'flex' : ''}`}>
        <Button
          ref={buttonRef}
          id={`${id}-button`}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby={`${labelId} ${id}-button`}
          title={
            swatchOnly
              ? `${label}: ${(current ?? options[selected])?.label}`
              : hideLabel
                ? label
                : hint
          }
          variant={swatchOnly ? 'icon' : variant}
          className={`flex gap-2 items-center max-w-full ${prop ? 'w-full' : ''} ${options.some((o) => o.ratio) ? styles.tagged : ''} ${swatchOnly ? styles.swatchOnly : ''} ${buttonClassName}`}
          onClick={() => setOpen((o) => !o)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setOpen(true);
            }
          }}
        >
          <Swatch {...(current ?? options[selected])} />
          {prop && !current ? (
            // Every option's words (and ratio) stacked in one cell, only the chosen one
            // shown, so the button keeps room for its longest: a pair of settings then
            // wraps at one sidebar width whatever's chosen, rather than jumping when a
            // longer choice is picked
            <span className={styles.reserve}>
              {options.map((option, i) => (
                <span
                  key={option.value}
                  aria-hidden={i !== selected || undefined}
                  className={i === selected ? styles.shown : styles.held}
                >
                  <span className="truncate">{option.label}</span>
                  {option.ratio && <RatioPill ratio={option.ratio} />}
                </span>
              ))}
            </span>
          ) : (
            <>
              <span className={swatchOnly ? 'sr-only' : 'truncate'}>
                {(current ?? options[selected])?.label}
              </span>
              {!current && options[selected]?.ratio && !swatchOnly && (
                <RatioPill ratio={options[selected].ratio} />
              )}
            </>
          )}
          {chevron && <span aria-hidden className={`${styles.chevron} ${prop ? 'ms-auto' : ''}`} />}
        </Button>
        {shown && (
          <div
            ref={listRef}
            popover="manual"
            role="listbox"
            aria-labelledby={labelId}
            onKeyDown={onListKey}
            className={`tierbinder-menu dropdown tierbinder-popup tierbinder-list tierbinder-anchored flex flex-col ${closing ? 'closing pointer-events-none' : ''}`}
          >
            {options.map((option, i) => (
              <button
                key={option.value}
                ref={(el) => {
                  optionRefs.current[i] = el;
                }}
                type="button"
                role="option"
                aria-selected={!current && i === selected}
                tabIndex={-1}
                className="tierbinder-option flex gap-2 items-center whitespace-nowrap aria-selected:font-semibold"
                onClick={() => {
                  onChange(option.value);
                  close();
                }}
              >
                <Swatch {...option} />
                <span className="min-w-0 truncate">{option.label}</span>
                {option.ratio && <RatioPill ratio={option.ratio} />}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// An option's color as a swatch, or its icon (also used by the search results' menu)
export function Swatch({ color, outlined, shape = 'square', icon }: Look) {
  if (icon)
    return (
      <span
        aria-hidden
        className={styles.icon}
        style={{ maskImage: `url('${icon}')` } as React.CSSProperties}
      />
    );
  return color ? (
    <span aria-hidden className={styles.swatchBox}>
      <span
        className={`${shape === 'card' ? styles.cardSwatch : styles.swatch} ${outlined ? styles.outlined : ''}`}
        style={
          {
            background: color,
            '--card-ratio': `${CARD_WIDTH} / ${CARD_HEIGHT}`,
          } as React.CSSProperties
        }
      />
    </span>
  ) : null;
}
