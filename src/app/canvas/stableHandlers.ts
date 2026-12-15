import React from 'react';

// Event handlers that keep their identity across renders, each calling the latest render's
// handler. react-konva unbinds and rebinds a node's listener whenever its handler is a new
// function, which every inline handler is on every render: on a board of many cards,
// re-rendered every frame while it rescales (the sidebar sliding, the window resizing), that
// was most of each frame's work.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handlers = Record<string, (...args: any[]) => unknown>;

export function useStableHandlers<T extends Handlers>(handlers: T): T {
  const latest = React.useRef(handlers);
  React.useLayoutEffect(() => {
    latest.current = handlers;
  });
  const [stable] = React.useState(
    // (the ref is read only when a handler is called, never during render)
    () =>
      Object.fromEntries(
        Object.keys(handlers).map((key) => [
          key,
          // (a function, so a Konva callback's `this`, its node, comes through)
          function (this: unknown, ...args: unknown[]) {
            return latest.current[key].apply(this, args);
          },
        ])
      ) as T
  );
  return stable;
}
