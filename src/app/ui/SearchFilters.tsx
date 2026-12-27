'use client';

import React from 'react';
import { DEFAULT_TIER_COLORS } from '../graphics/tier-list/model';
import { activeFilters, MAX_SETS, type SearchOptions } from '../searchOptions';
import type { CardSet } from '../sets';
import { useAnchored, usePopup } from './anchored';
import Button from './Button';
import Checkbox from './Checkbox';
import styles from './SearchFilters.module.css';
import { PETREL_950, darkReadsBetter } from '../color';

// None ticked means every set. Ticked sets' checkboxes take `colors` in the order they were
// ticked, starting over once they run out.

// White on the default tier colors by choice, though it's faint on yellow
const DEFAULT_COLORS = new Set(DEFAULT_TIER_COLORS);
// check-dark.svg also draws in it: an SVG used as a background can't read CSS variables
const DARK = PETREL_950;

function checkOn(color: string): 'light' | 'dark' {
  if (DEFAULT_COLORS.has(color.toLowerCase())) return 'light';
  return darkReadsBetter(color, DARK) ? 'dark' : 'light';
}

export default function SearchFilters({
  cardSets,
  options,
  colors,
  onChange,
}: {
  // Newest first
  cardSets: CardSet[];
  options: SearchOptions;
  colors: string[];
  onChange: (options: SearchOptions) => void;
}) {
  const [query, setQuery] = React.useState('');
  const id = React.useId();
  const boxRef = React.useRef<HTMLDivElement>(null);
  const { open, setOpen, shown, closing } = usePopup(boxRef);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const popupRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);

  useAnchored(shown, buttonRef, popupRef);

  const listRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const list = listRef.current;
    if (!open || !list) return;
    const first = list.querySelector('input:checked')?.closest('label');
    // Both measured from the popup (offsetTop isn't changed by its opening transform)
    list.scrollTop = first instanceof HTMLElement ? first.offsetTop - list.offsetTop : 0;
  }, [open]);

  // On touch screens, focusing the field would bring up the keyboard over the list: the
  // popup itself takes focus, so screen readers move into it and Escape closes it
  React.useEffect(() => {
    if (!open) return;
    if (matchMedia('(pointer: fine)').matches) searchRef.current?.focus();
    else popupRef.current?.focus({ preventScroll: true });
  }, [open]);

  const count = activeFilters(options);
  // The code of one too new to be listed yet
  const names = options.sets.map((code) => cardSets.find((s) => s.code === code)?.name ?? code);
  const full = count >= MAX_SETS;
  const term = query.trim().toLowerCase();
  const sets = term
    ? cardSets.filter(
        (s) => s.name.toLowerCase().includes(term) || s.code.toLowerCase().includes(term)
      )
    : cardSets;
  const toggle = (code: string, on: boolean) =>
    onChange({
      ...options,
      sets: on ? [...options.sets, code] : options.sets.filter((c) => c !== code),
    });

  return (
    <div ref={boxRef} className={`${styles.split} relative`} data-filtered={count > 0 || undefined}>
      <Button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-popup`}
        // For a name cut short, or the ones behind "+2"
        title={count ? names.join(', ') : undefined}
        className={`${styles.splitMain} flex gap-2 items-center min-w-0`}
        onClick={() => {
          // Starts from the whole list, not the last search
          if (!open) setQuery('');
          setOpen(!open);
        }}
      >
        <span aria-hidden className={styles.icon} />
        {count > 0 && <span className="sr-only">Sets: </span>}
        {count ? (
          <>
            <span className={styles.setsLabel}>{names[0]}</span>
            {count > 1 && ` +${count - 1}`}
          </>
        ) : (
          'Sets'
        )}
        {count > 1 && <span className="sr-only"> ({names.join(', ')})</span>}
      </Button>
      {/* Tucked away (and inert) with none ticked */}
      <Button
        type="button"
        variant="icon"
        className={`${styles.splitEnd} ${styles.clear}`}
        aria-label="Clear sets"
        title="Clear sets"
        disabled={count === 0}
        inert={count === 0}
        onClick={() => {
          onChange({ ...options, sets: [] });
          setOpen(false);
          buttonRef.current?.focus();
        }}
      >
        <span aria-hidden className={styles.clearIcon} />
      </Button>
      {shown && (
        <div
          ref={popupRef}
          id={`${id}-popup`}
          popover="manual"
          role="dialog"
          tabIndex={-1}
          aria-label="Filter by set"
          onKeyDown={(e) => {
            // The page's own Escape would also deselect the card
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
              buttonRef.current?.focus();
            }
          }}
          className={`tierbinder-menu dropdown tierbinder-popup tierbinder-anchored ${styles.popup} ${closing ? 'closing pointer-events-none' : ''}`}
        >
          <span className={styles.searchField}>
            <input
              ref={searchRef}
              className="tierbinder-field"
              aria-label="Search sets"
              placeholder="Search sets"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="tierbinder-clear"
                aria-label="Clear set search"
                title="Clear set search"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
              >
                <span aria-hidden />
              </button>
            )}
          </span>
          {/* Not a fieldset: in a rounded box that clips it, Chrome doesn't scroll one with the
              wheel while the pointer is between its rows */}
          <div ref={listRef} role="group" aria-label="Sets" className={styles.sets}>
            {sets.map((s) => {
              const ticked = options.sets.indexOf(s.code);
              const tick = ticked >= 0 && colors.length ? colors[ticked % colors.length] : null;
              return (
                <Checkbox
                  key={s.code}
                  checked={ticked >= 0}
                  // At the limit, only ticked sets can change
                  disabled={ticked < 0 && full}
                  color={tick ?? undefined}
                  check={tick ? checkOn(tick) : undefined}
                  onChange={(on) => toggle(s.code, on)}
                >
                  <span className={styles.setName}>{s.name}</span>
                  <span className={styles.code}>{s.code}</span>
                </Checkbox>
              );
            })}
            {!sets.length && <p className={styles.code}>No Sets Match</p>}
          </div>
          {full && <p className={styles.code}>Up to {MAX_SETS} Sets at a Time</p>}
          {count > 0 && (
            <Button
              type="button"
              className="self-start"
              onClick={() => onChange({ ...options, sets: [] })}
            >
              Clear Sets
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
