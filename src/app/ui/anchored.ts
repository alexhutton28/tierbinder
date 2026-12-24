import React from 'react';
import { FOLD_CLEARANCE } from './motion';

// In the top layer, so a popup floats over the board instead of being clipped by, or
// widening, the sidebar. The CSS keeps it inside the window.
export function useAnchored(
  shown: boolean,
  buttonRef: React.RefObject<HTMLElement | null>,
  popupRef: React.RefObject<HTMLElement | null>,
  // Changes when what the popup shows does while it stays open, so it's placed again
  content?: unknown
) {
  React.useLayoutEffect(() => {
    const popup = popupRef.current;
    const button = buttonRef.current;
    if (!shown || !popup || !button) return;
    const place = () => {
      const box = button.getBoundingClientRect();
      const below = window.innerHeight - box.bottom;
      const above = box.top;
      popup.dataset.side = popup.scrollHeight > below && above > below ? 'above' : 'below';
      popup.style.setProperty('--anchor-top', `${box.bottom}px`);
      popup.style.setProperty('--anchor-bottom', `${window.innerHeight - box.top}px`);
      popup.style.setProperty('--anchor-left', `${box.left}px`);
      popup.style.setProperty('--anchor-width', `${box.width}px`);
      popup.style.setProperty('--anchor-popup-width', `${popup.offsetWidth}px`);
    };
    if (!popup.matches(':popover-open')) popup.showPopover?.();
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [shown, buttonRef, popupRef, content]);
}

// `shown` stays true while it folds closed (`closing`). `boxRef` holds its button and
// itself.
export function usePopup(boxRef: React.RefObject<HTMLElement | null>) {
  const [open, setOpen] = React.useState(false);
  const [shown, setShown] = React.useState(false);
  if (open && !shown) setShown(true);
  const closing = shown && !open;
  React.useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => setShown(false), FOLD_CLEARANCE);
    return () => clearTimeout(timer);
  }, [closing]);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node && boxRef.current?.contains(e.target))) setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open, boxRef]);

  return { open, setOpen, shown, closing };
}
