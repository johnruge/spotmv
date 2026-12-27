import type { StagedChange } from "./staging";

/** Changes that wait in this tab while Spotify asks whether they may be made. */
export interface Pending {
  readonly changes: readonly StagedChange[];
  /** What the playlists held when the changes were reviewed, as track URIs. */
  readonly seen: Readonly<Record<string, readonly string[]>>;
}

const KEY = "spotmv-pending";

export function keepPending(pending: Pending): void {
  sessionStorage.setItem(KEY, JSON.stringify(pending));
}

export function readPending(): Pending | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Pending | null;
  } catch {
    return null;
  }
}

/** Once they've been picked up, reloading the page mustn't make them again. */
export function clearPending(): void {
  sessionStorage.removeItem(KEY);
}
