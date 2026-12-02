import { DependencyList, useEffect, useState } from 'react';

/**
 * One-shot async read for screens that don't need shared state (leaderboard, a
 * public profile).
 *
 * These reads cross the network, so a rejection is expected rather than
 * exceptional: it is caught here and reported through onError, leaving the
 * value null so the screen falls back to its empty state instead of raising an
 * unhandled rejection and rendering nothing with no explanation.
 */
export function useAsync<T>(
  load: () => Promise<T>,
  deps: DependencyList,
  onError?: (error: Error) => void
): T | null {
  const [value, setValue] = useState<T | null>(null);

  useEffect(() => {
    let active = true;
    load()
      .then((result) => {
        if (active) setValue(result);
      })
      .catch((error: Error) => {
        if (active) onError?.(error);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return value;
}
