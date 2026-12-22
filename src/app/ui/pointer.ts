// How far (px) a touch moves before it counts as a move rather than a press held still: a
// search result's long press is cancelled past it, and a press in the one-row card tray
// decides there whether it pans the tray or drags a card
export const TOUCH_SLOP = 8;

// A touch press held this long (ms) without moving past TOUCH_SLOP opens a menu: a search
// result's, or a card's on the board or in the card tray, as long presses go on phones
export const LONG_PRESS = 500;

// Calls onHeld once a press has been held LONG_PRESS without lifting or moving past
// TOUCH_SLOP. Returns what cancels it, safe to call again afterwards.
export function holdPress(
  { pointerId, clientX, clientY }: Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY'>,
  onHeld: () => void
) {
  const move = (e: PointerEvent) => {
    if (
      e.pointerId === pointerId &&
      Math.hypot(e.clientX - clientX, e.clientY - clientY) > TOUCH_SLOP
    )
      stop();
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId === pointerId) stop();
  };
  const timer = window.setTimeout(() => {
    stop();
    onHeld();
  }, LONG_PRESS);
  const stop = () => {
    clearTimeout(timer);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  return stop;
}
