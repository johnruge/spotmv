import { useEffect, useState, useSyncExternalStore } from "react";

/** The same width as in the style sheets. */
export const SMALL = "(max-width: 47.5rem)";

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(SMALL);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Whether the screen is about the size of a phone. */
export function useSmall(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(SMALL).matches, () => false);
}

/** Stays true for a while after `on` stops being, so there's time to see what happened. */
export function useLinger(on: boolean, ms: number): boolean {
  const [held, setHeld] = useState(on);
  if (on && !held) setHeld(true);
  useEffect(() => {
    if (on || !held) return;
    const timer = setTimeout(() => setHeld(false), ms);
    return () => clearTimeout(timer);
  }, [on, held, ms]);
  return on || held;
}
