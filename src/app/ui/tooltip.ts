import React from 'react';
import { readDuration } from './motion';

// Our own tooltips, for every `title` on the page: the browser's wait a fixed, long time,
// look like the system's and show again only after the pointer rests. One tooltip (a
// manual popover, so it floats over open popups too) takes over the title of what's under a
// mouse or pen, or focused from the keyboard: the first waits --duration-tooltip-wait, so
// passing over a button doesn't flash one; then, while one is showing or for
// --duration-tooltip-linger after, the next shows at once, with no fade, so moving along a
// row of buttons reads each straight away. A press, Escape or a scroll puts it away until
// the pointer leaves. The title is held (taken off the element, so the browser's own
// tooltip never shows too) only while it's pointed at or focused, and screen readers get it
// as the element's description (or its name, for one with no other) meanwhile. Nothing
// changes on touch screens, which have no hover.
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

    // What the title is held from, its title, and how screen readers were given it
    let target: HTMLElement | null = null;
    let held = '';
    let gave: 'description' | 'name' | null = null;
    // How it was reached (focus is let go on blur, the pointer on leaving)
    let via: 'pointer' | 'focus' = 'pointer';
    let shown = false;
    // Put away by a press, Escape or a scroll: not shown again until it's let go
    let quiet = false;
    let lastHidden = -Infinity;
    let timer = 0;
    // A title set while it's held (React changing it, "Expand sidebar" once collapsed): held
    // instead, and the tooltip follows
    const watch = new MutationObserver(() => {
      const title = target?.getAttribute('title');
      if (!target || title == null) return;
      target.removeAttribute('title');
      held = title;
      tip.textContent = title;
      if (gave === 'name') target.setAttribute('aria-label', title);
      if (shown) place();
    });

    const space = (name: string) => parseFloat(getComputedStyle(root).getPropertyValue(name)) || 0;
    // Under the element, or above it when it doesn't fit below; 8px inside the window
    const place = () => {
      if (!target) return;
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
    };
    const show = (instant: boolean) => {
      if (!target?.isConnected || quiet) return;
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
    // Gives the title back
    const letGo = () => {
      hide();
      quiet = false;
      watch.disconnect();
      if (!target) return;
      if (target.getAttribute('title') == null) target.setAttribute('title', held);
      if (gave === 'description') target.removeAttribute('aria-describedby');
      if (gave === 'name') target.removeAttribute('aria-label');
      target = null;
      gave = null;
    };
    const take = (el: HTMLElement, how: 'pointer' | 'focus') => {
      letGo();
      target = el;
      via = how;
      held = el.getAttribute('title') ?? '';
      el.removeAttribute('title');
      tip.textContent = held;
      const named =
        el.hasAttribute('aria-label') ||
        el.hasAttribute('aria-labelledby') ||
        !!el.textContent?.trim() ||
        !!el.querySelector('img[alt]:not([alt=""])');
      if (!named) {
        el.setAttribute('aria-label', held);
        gave = 'name';
      } else if (!el.hasAttribute('aria-describedby')) {
        el.setAttribute('aria-describedby', tip.id);
        gave = 'description';
      }
      watch.observe(el, { attributes: true, attributeFilter: ['title'] });
      // At once while one is showing or just was; otherwise after the wait
      if (shown || performance.now() - lastHidden < readDuration('--duration-tooltip-linger')) {
        show(true);
      } else {
        timer = window.setTimeout(() => show(false), readDuration('--duration-tooltip-wait'));
      }
    };
    const titled = (node: EventTarget | null) =>
      node instanceof Element ? node.closest<HTMLElement>('[title]') : null;

    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !hover.matches) return;
      if (target && via === 'pointer' && target.contains(e.target as Node)) return;
      const el = titled(e.target);
      if (el) take(el, 'pointer');
    };
    const onOut = (e: PointerEvent) => {
      if (!target || via !== 'pointer') return;
      if (!target.contains(e.relatedTarget as Node | null)) letGo();
    };
    const onFocus = (e: FocusEvent) => {
      if (root.dataset.input !== 'key' || !hover.matches) return;
      const el = titled(e.target);
      if (el && el === e.target) take(el, 'focus');
    };
    const onBlur = (e: FocusEvent) => {
      if (target && via === 'focus' && e.target === target) letGo();
    };
    const putAway = () => {
      hide();
      if (target) quiet = true;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') putAway();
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
