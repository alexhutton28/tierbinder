// px a touch moves before it counts as a move rather than a press held still
export const TOUCH_SLOP = 8;

// ms
export const LONG_PRESS = 500;

// Returns what cancels it, safe to call again afterwards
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
