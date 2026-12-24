// Scrolls down only as far as needed, and never past the top of `el`, so whatever opened it
// stays in sight when it's taller than the panel

const REVEAL_MARGIN = 16;
// Past --duration-drop (a disclosure) and --duration-move (the card tray sliding in under a
// phone's board, moving the sidebar)
const OPEN_WAIT = 600;

function scroller(el: HTMLElement) {
  let box = el.parentElement;
  while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  return box;
}

function hiddenBelow(el: HTMLElement, box: HTMLElement) {
  const { top, bottom } = el.getBoundingClientRect();
  const view = box.getBoundingClientRect();
  return Math.min(bottom + REVEAL_MARGIN - view.bottom, top - view.top);
}

// Followed each frame as it grows, since the panel can't scroll to where the foot will be
// until it's that tall
export function followOpen(el: HTMLElement) {
  const box = scroller(el);
  if (!box) return;
  let frame = 0;
  const follow = () => {
    const hidden = hiddenBelow(el, box);
    if (hidden > 0) box.scrollTop += hidden;
    frame = requestAnimationFrame(follow);
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    el.removeEventListener('transitionend', onEnd);
    const hidden = hiddenBelow(el, box);
    if (hidden > 0) box.scrollTop += hidden;
  };
  const onEnd = (e: TransitionEvent) => {
    if (e.target === el && e.propertyName === 'grid-template-rows') stop();
  };
  el.addEventListener('transitionend', onEnd);
  const timer = setTimeout(stop, OPEN_WAIT);
  frame = requestAnimationFrame(follow);
}

// Where neither the top nor scrollend comes (a hidden tab)
const TOP_WAIT = 800;

// `then` changes the box's contents, so it waits until the top is reached: the scroll would
// be cut short by the contents shrinking under it. Safari has no scrollend.
export function toTopThen(box: HTMLElement, then: () => void) {
  if (box.scrollTop <= 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    box.scrollTop = 0;
    then();
    return;
  }
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    box.removeEventListener('scroll', onScroll);
    box.removeEventListener('scrollend', finish);
    clearTimeout(timer);
    then();
  };
  const onScroll = () => {
    if (box.scrollTop <= 0) finish();
  };
  box.addEventListener('scroll', onScroll);
  box.addEventListener('scrollend', finish);
  const timer = setTimeout(finish, TOP_WAIT);
  box.scrollTo({ top: 0, behavior: 'smooth' });
}
