import { useState } from "react";

/**
 * True once `value` has changed while the viewer stayed on the same `scope` (a case or incident
 * id). Entrances use it so motion marks a change the system made under a watching user, and never
 * plays on arrival or while moving through the queue.
 */
export function useChangedWhileWatching<T>(value: T, scope: string): boolean {
  const [seen, setSeen] = useState({ scope, value, changed: false });
  if (seen.scope !== scope) {
    setSeen({ scope, value, changed: false });
    return false;
  }
  if (!Object.is(seen.value, value)) {
    setSeen({ scope, value, changed: true });
    return true;
  }
  return seen.changed;
}
