import React from 'react';

// Marked on <html> as data-input, so what the keyboard opens, closes or moves shows at once
// in CSS: motion only makes a shortcut feel slow. Only changes are written, so typing
// doesn't restyle the page on every key.
export function useInputModality() {
  React.useEffect(() => {
    const root = document.documentElement;
    const set = (input: 'key' | 'pointer') => {
      if (root.dataset.input !== input) root.dataset.input = input;
    };
    const onKey = () => set('key');
    const onPointer = () => set('pointer');
    // Captured, so it's marked before anything the press does
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointer, true);
      delete root.dataset.input;
    };
  }, []);
}

// For timers that wait out an animation the keyboard skips
export function keyed() {
  return document.documentElement.dataset.input === 'key';
}
