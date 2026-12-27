import type { Write } from "./plan";
import type { StagedChange } from "./staging";

/** Changes that wait in this tab while Spotify asks whether they may be made. */
export interface Pending {
  /** Comes back with the answer, so that only a yes to this request makes these changes. */
  readonly id: string;
  readonly changes: readonly StagedChange[];
  /** What the playlists held when the changes were reviewed, as track URIs. */
  readonly seen: Readonly<Record<string, readonly string[]>>;
  /** Exactly what was reviewed. If it would come out any other way now, it has to be reviewed again. */
  readonly writes: readonly Write[];
}

const KEY = "spotmv-pending";
const OPEN = "spotmv-open";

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

/** Which playlists are open, so that they still are after a reload or a visit to Spotify. */
export function keepOpen(ids: readonly (string | null)[]): void {
  sessionStorage.setItem(OPEN, JSON.stringify(ids));
}

export function readOpen(): readonly (string | null)[] | undefined {
  if (typeof sessionStorage === "undefined") return undefined;
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(OPEN) ?? "null");
    return Array.isArray(ids) && ids.length > 0 ? ids : undefined;
  } catch {
    return undefined;
  }
}

/** Once they've been picked up, reloading the page mustn't make them again. */
export function clearPending(): void {
  sessionStorage.removeItem(KEY);
}
