// px a touch moves before it counts as a move rather than a press held still
export const TOUCH_SLOP = 8;

// ms
const LONG_PRESS = 500;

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

// The rest of a press whose pointerdown closed something (View), which lets presses through
// as it closes: without this it would also press what's under it. iOS picks what a tap's
// click lands on where the finger lifts, so cancelling the pointerdown isn't enough. Ends
// with the click, or the next press or key when none comes (a press dragged away, a
// right-click).
const PRESS_EVENTS = ['pointerup', 'touchend', 'mousedown', 'mouseup', 'click', 'contextmenu'];

export function swallowPress(down: PointerEvent) {
  down.preventDefault();
  const swallow = (e: Event) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'click') end();
  };
  const end = () => {
    for (const type of PRESS_EVENTS) window.removeEventListener(type, swallow, true);
    window.removeEventListener('pointerdown', end, true);
    window.removeEventListener('keydown', end, true);
  };
  for (const type of PRESS_EVENTS) window.addEventListener(type, swallow, true);
  // Added while the closing pointerdown is still going, so it doesn't end it
  window.addEventListener('pointerdown', end, true);
  window.addEventListener('keydown', end, true);
}
