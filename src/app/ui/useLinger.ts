import React from 'react';
import { FOLD_CLEARANCE } from './motion';

// Keeps a popup's last value on screen while it folds closed: `shown` outlives `value` going
// null by FOLD_CLEARANCE, with `closing` true meanwhile. `drop` takes it away at once.
export function useLinger<T>(value: T | null) {
  const [shown, setShown] = React.useState(value);
  if (value !== null && value !== shown) setShown(value);
  const closing = value === null && shown !== null;
  React.useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => setShown(null), FOLD_CLEARANCE);
    return () => clearTimeout(timer);
  }, [closing]);
  const drop = React.useCallback(() => setShown(null), []);
  return { shown, closing, drop };
}
