'use client';

import React from 'react';
import { usePopup } from './anchored';
import { placeTip } from './tooltip';
import styles from './HeadingInfo.module.css';

// A popup rather than a tooltip, so a tap opens it on touch screens too
export default function HeadingInfo({
  heading,
  label,
  children,
}: {
  heading: string;
  label: string;
  children: React.ReactNode;
}) {
  const id = React.useId();
  const boxRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const popupRef = React.useRef<HTMLDivElement>(null);
  const { open, setOpen } = usePopup(boxRef);

  // Focus moves into it, so screen readers read it and Escape reaches it
  React.useLayoutEffect(() => {
    const popup = popupRef.current;
    const button = buttonRef.current;
    if (!open || !popup || !button) return;
    const place = () => placeTip(popup, button);
    popup.showPopover?.();
    place();
    popup.focus({ preventScroll: true });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  return (
    <div
      ref={boxRef}
      className="flex gap-2 items-start"
      onKeyDown={(e) => {
        // The page's own Escape would also deselect the card
        if (open && e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
          buttonRef.current?.focus();
        }
      }}
      onBlur={(e) => {
        // Safari doesn't focus a pressed button, so focus landing nowhere doesn't close it
        if (e.relatedTarget instanceof Node && !boxRef.current?.contains(e.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <h3 className="tierbinder-heading">{heading}</h3>
      <button
        ref={buttonRef}
        type="button"
        className={styles.info}
        aria-label={label}
        // No tooltip while its popup is open, nor as focus comes back to it on closing
        title={open ? undefined : label}
        aria-expanded={open}
        aria-controls={open ? `${id}-popup` : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden className={styles.icon} />
      </button>
      {open && (
        <div
          ref={popupRef}
          id={`${id}-popup`}
          popover="manual"
          role="dialog"
          tabIndex={-1}
          aria-label={label}
          className={`tierbinder-popup tierbinder-tooltip ${styles.popup}`}
        >
          {children}
        </div>
      )}
    </div>
  );
}
