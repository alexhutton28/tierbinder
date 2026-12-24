import React from 'react';
import { readDuration } from './motion';

// Our own tooltips, for every `title` on the page: the browser's wait a fixed, long time
// and look like the system's. The title is emptied on the element while it's pointed at or
// focused, so the browser's own never shows too, and screen readers get it as the element's
// description (or name) meanwhile. NAMEABLE is what a screen reader names.
const NAMEABLE = 'button, a[href], input, select, textarea, img, svg, [role], [tabindex]';

const space = (name: string) =>
  parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;

// Also places popups that look like a tooltip (ui/HeadingInfo.tsx)
export function placeTip(tip: HTMLElement, target: HTMLElement) {
  const box = target.getBoundingClientRect();
  const gap = space('--spacing-2');
  const edge = space('--spacing-3');
  const below = box.bottom + gap + tip.offsetHeight <= window.innerHeight - edge;
  tip.dataset.side = below ? 'below' : 'above';
  const top = below ? box.bottom + gap : box.top - gap - tip.offsetHeight;
  const left = Math.min(
    Math.max(edge, box.left + box.width / 2 - tip.offsetWidth / 2),
    window.innerWidth - edge - tip.offsetWidth
  );
  tip.style.top = `${Math.max(edge, top)}px`;
  tip.style.left = `${left}px`;
}

export function useTooltips() {
  React.useEffect(() => {
    const hover = matchMedia('(hover: hover) and (pointer: fine)');
    const root = document.documentElement;
    const tip = document.createElement('div');
    tip.id = 'tierbinder-tooltip';
    tip.className = 'tierbinder-popup tierbinder-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.popover = 'manual';
    document.body.append(tip);

    let target: HTMLElement | null = null;
    let held = '';
    // React dropped the title while it was held: not given back
    let dropped = false;
    // What it gave screen readers, so only that is taken back
    let gave: { attr: 'aria-describedby' | 'aria-label'; value: string } | null = null;
    let via: 'pointer' | 'focus' = 'pointer';
    let shown = false;
    // Put away by a press, Escape or a scroll: not shown again until it's let go
    let quiet = false;
    let lastHidden = -Infinity;
    let timer = 0;
    // An empty title still keeps the browser's own tooltip away, and lets a change from
    // React show here. A new title is held instead and the tooltip follows; one React takes
    // away is gone.
    const watch = new MutationObserver(() => {
      if (!target) return;
      const title = target.getAttribute('title');
      if (title === '') return;
      if (title == null) {
        dropped = true;
        hide();
        return;
      }
      dropped = false;
      held = title;
      target.setAttribute('title', '');
      tip.textContent = title;
      if (gave?.attr === 'aria-label' && target.getAttribute('aria-label') === gave.value) {
        target.setAttribute('aria-label', title);
        gave.value = title;
      }
      if (shown) place();
    });

    const place = () => {
      if (target) placeTip(tip, target);
    };
    const show = (instant: boolean) => {
      if (!target?.isConnected || quiet || dropped) return;
      tip.toggleAttribute('data-instant', instant);
      // Shown again each time, so it's the newest thing in the top layer, over any popup
      // opened since
      if (tip.matches(':popover-open')) tip.hidePopover();
      tip.showPopover();
      place();
      shown = true;
    };
    const hide = () => {
      clearTimeout(timer);
      if (!shown) return;
      tip.hidePopover();
      shown = false;
      lastHidden = performance.now();
    };
    const letGo = () => {
      hide();
      quiet = false;
      watch.disconnect();
      if (!target) return;
      if (!dropped && target.getAttribute('title') === '') target.setAttribute('title', held);
      // React may have set its own since
      if (gave && target.getAttribute(gave.attr) === gave.value) target.removeAttribute(gave.attr);
      target = null;
      gave = null;
      dropped = false;
    };
    const take = (el: HTMLElement, how: 'pointer' | 'focus') => {
      letGo();
      target = el;
      via = how;
      held = el.getAttribute('title') ?? '';
      el.setAttribute('title', '');
      tip.textContent = held;
      // A label's title is its field's, read with the label's words. ARIA allows a plain
      // wrapper (a div or span with no role) no name, and its controls carry their own.
      if (el.tagName !== 'LABEL' && el.matches(NAMEABLE)) {
        const named =
          el.hasAttribute('aria-label') ||
          el.hasAttribute('aria-labelledby') ||
          !!el.textContent?.trim() ||
          (el instanceof HTMLImageElement && !!el.alt) ||
          !!el.querySelector('img[alt]:not([alt=""])');
        if (!named) gave = { attr: 'aria-label', value: held };
        else if (!el.hasAttribute('aria-describedby')) {
          gave = { attr: 'aria-describedby', value: tip.id };
        }
        if (gave) el.setAttribute(gave.attr, gave.value);
      }
      watch.observe(el, { attributes: true, attributeFilter: ['title'] });
      if (shown || performance.now() - lastHidden < readDuration('--duration-tooltip-linger')) {
        show(true);
      } else {
        timer = window.setTimeout(() => show(false), readDuration('--duration-tooltip-wait'));
      }
    };
    const titled = (node: EventTarget | null) =>
      node instanceof Element ? node.closest<HTMLElement>('[title]:not([title=""])') : null;

    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !hover.matches) return;
      if (target && via === 'pointer' && target.isConnected && target.contains(e.target as Node)) {
        return;
      }
      // Its element may have been removed under the pointer by a shortcut
      if (target && via === 'pointer') letGo();
      const el = titled(e.target);
      if (el) take(el, 'pointer');
    };
    const onOut = (e: PointerEvent) => {
      if (!target || via !== 'pointer') return;
      if (!target.contains(e.relatedTarget as Node | null)) letGo();
    };
    // A removed element sends no focusout. :focus-visible leaves out focus handed back to a
    // button as its popup closes.
    const onFocus = (e: FocusEvent) => {
      if (target && via === 'focus' && target !== e.target) letGo();
      if (root.dataset.input !== 'key' || !hover.matches) return;
      const el = titled(e.target);
      if (el && el === e.target && el.matches(':focus-visible') && el !== target) {
        take(el, 'focus');
      }
    };
    const onBlur = (e: FocusEvent) => {
      if (target && via === 'focus' && e.target === target) letGo();
    };
    const putAway = () => {
      hide();
      if (target) quiet = true;
    };
    // As the browser's own do: what it named may be about to change or go
    const onKey = (e: KeyboardEvent) => {
      if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) putAway();
    };
    document.addEventListener('pointerover', onOver, true);
    document.addEventListener('pointerout', onOut, true);
    document.addEventListener('focusin', onFocus, true);
    document.addEventListener('focusout', onBlur, true);
    document.addEventListener('pointerdown', putAway, true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('scroll', putAway, true);
    window.addEventListener('resize', putAway);
    window.addEventListener('blur', letGo);
    return () => {
      letGo();
      tip.remove();
      document.removeEventListener('pointerover', onOver, true);
      document.removeEventListener('pointerout', onOut, true);
      document.removeEventListener('focusin', onFocus, true);
      document.removeEventListener('focusout', onBlur, true);
      document.removeEventListener('pointerdown', putAway, true);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('scroll', putAway, true);
      window.removeEventListener('resize', putAway);
      window.removeEventListener('blur', letGo);
    };
  }, []);
}
