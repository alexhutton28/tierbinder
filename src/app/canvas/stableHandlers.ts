import React from 'react';

// Handlers that keep their identity across renders, each calling the latest render's.
// react-konva unbinds and rebinds a node's listener whenever its handler is a new function:
// on a board of many cards, re-rendered every frame while it rescales, that was most of
// each frame's work. The editor's memoized parts (the canvas, the card tray, the
// settings, the results) need it too: one inline handler and they redraw every render.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handlers = Record<string, (...args: any[]) => unknown>;

export function useStableHandlers<T extends Handlers>(handlers: T): T {
  const latest = React.useRef(handlers);
  React.useLayoutEffect(() => {
    latest.current = handlers;
  });
  const [stable] = React.useState(
    () =>
      Object.fromEntries(
        Object.keys(handlers).map((key) => [
          key,
          // A function, so a Konva callback's `this`, its node, comes through
          function (this: unknown, ...args: unknown[]) {
            return latest.current[key].apply(this, args);
          },
        ])
      ) as T
  );
  return stable;
}
