import { useEffect, useRef } from "react";

/**
 * Focus falls to the top of the page when the button that has it goes away,
 * which leaves a keyboard user lost. This moves it to the nearest thing marked
 * `data-focus-home` instead: the song list it was in, or the tray.
 */
export function useFocusHome(): void {
  const last = useRef<HTMLElement | null>(null);
  const home = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onFocus = ({ target }: FocusEvent) => {
      last.current = target as HTMLElement;
      // A dialog comes and goes, so remember what is behind it.
      if (!last.current.closest("dialog")) home.current = last.current.closest("[data-focus-home]");
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);

  // After every render, because any of them can remove a button.
  useEffect(() => {
    // Something made inert keeps focus for a moment, until the browser notices.
    const active = document.activeElement;
    if (!last.current || (active !== document.body && !active?.closest("[inert]"))) return;
    if (last.current.isConnected && !last.current.closest("[inert]")) return;
    const place =
      document.querySelector<HTMLElement>("dialog[open]") ??
      (home.current?.isConnected ? home.current : document.querySelector("[data-focus-home]"));
    const target = place?.querySelector<HTMLElement>("[role=listbox], [data-first-focus]") ?? place;
    // One row of a list can be scrolled out of sight. A whole list or panel can't.
    target?.focus({ preventScroll: !target.hasAttribute("data-first-focus") });
  });
}
