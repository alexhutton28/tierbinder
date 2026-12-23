// How far (px) a touch moves before it counts as a move rather than a press held still: a
// search result's long press is cancelled past it, and a press in the one-row card tray
// decides there whether it pans the tray or drags a card
export const TOUCH_SLOP = 8;

// A touch press held this long (ms) without moving past TOUCH_SLOP opens a menu: a search
// result's, or a card's on the board or in the card tray, as long presses go on phones
export const LONG_PRESS = 500;

// The rest of a press whose pointerdown closed something (View), so it only closes it:
// nothing under it acts on the press once it lets presses through. Its mouse events are
// cancelled (preventDefault on the pointerdown), and its pointerup, touchend, mousedown,
// mouseup, click and contextmenu stop at the window (captured, so before React's and
// Konva's listeners; iOS hit-tests the tap's click where the finger lifts, by when the
// view has stopped taking presses). It ends with the click, or with the next press or key
// when none comes (a press dragged away, or a right-click, which has no click).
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
