'use client';

import React from 'react';
import { flushSync } from 'react-dom';
import { useAnchored, usePopup } from './anchored';
import Button from './Button';
import styles from './ClearButton.module.css';

// A button opening a menu of clears, so nothing is cleared by one press

export type ClearChoice = { label: string; onSelect: () => void };

export default function ClearButton({
  choices,
  onEmptied,
  secondary = false,
  label,
  children,
}: {
  choices: ClearChoice[];
  // The button is disabled then, so focus would be lost
  onEmptied?: () => void;
  secondary?: boolean;
  label?: string;
  children: string;
}) {
  const id = React.useId();
  const boxRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);

  const { open, setOpen, shown, closing } = usePopup(boxRef);
  useAnchored(shown, buttonRef, menuRef);

  React.useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
  }, [open]);

  return (
    <div ref={boxRef} className="relative">
      <Button
        ref={buttonRef}
        variant={secondary ? 'secondary' : 'default'}
        size={secondary ? 'large' : 'default'}
        aria-label={label}
        disabled={!choices.length}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={shown ? `${id}-menu` : undefined}
        className="flex items-center"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {children}
      </Button>
      {shown && (
        <div
          ref={menuRef}
          id={`${id}-menu`}
          popover="manual"
          role="menu"
          aria-label={label ?? children}
          onKeyDown={(e) => {
            // The page's own Escape would also deselect the card
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
              buttonRef.current?.focus();
            }
            if (e.key === 'Tab') setOpen(false);
            // The page's Delete and Backspace (removing the selected card) don't reach it
            if (e.key === 'Delete' || e.key === 'Backspace') e.stopPropagation();
            const items = [
              ...(menuRef.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? []),
            ];
            const at = items.indexOf(document.activeElement as HTMLElement);
            const next =
              e.key === 'ArrowDown'
                ? (at + 1) % items.length
                : e.key === 'ArrowUp'
                  ? (at - 1 + items.length) % items.length
                  : e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? items.length - 1
                      : null;
            if (next !== null) {
              e.preventDefault();
              items[next]?.focus();
            }
          }}
          className={`${styles.menu} tierbinder-menu dropdown tierbinder-popup tierbinder-list tierbinder-anchored flex flex-col ${closing ? 'closing pointer-events-none' : ''}`}
        >
          {choices.map((choice) => (
            <button
              key={choice.label}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="tierbinder-option whitespace-nowrap"
              onClick={() => {
                flushSync(() => {
                  setOpen(false);
                  choice.onSelect();
                });
                // The choice may have sent focus somewhere else, or be gone, leaving focus
                // nowhere
                const at = document.activeElement;
                if (at && at !== document.body && !menuRef.current?.contains(at)) return;
                if (buttonRef.current?.disabled) onEmptied?.();
                else buttonRef.current?.focus();
              }}
            >
              {choice.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
