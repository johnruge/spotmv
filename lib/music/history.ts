import type { TrackList, Write } from "./plan";
import { planRestore } from "./restore";
import type { PlaylistItem } from "./service";
import type { Lists } from "./staging";

/** One save, with what it takes to go back to before it. Holds no more of Spotify's data than that. */
export interface Save {
  readonly id: string;
  /** ISO 8601. */
  readonly at: string;
  /** What was done, in words. */
  readonly what: readonly string[];
  readonly lists: readonly SavedList[];
}

export interface SavedList {
  readonly id: string;
  readonly name: string;
  /** Track URIs, in order. */
  readonly before: readonly string[];
  /** Null until the save finished. If it never did, it was cut off. */
  readonly after: readonly string[] | null;
}

/** Where saves are kept. */
export interface HistoryStore {
  /** Newest first. */
  list(): Promise<readonly Save[]>;
  /** Adds a save, or replaces the one with the same id. */
  put(save: Save): Promise<void>;
}

/** For the demo: gone when the page is. */
export class MemoryHistory implements HistoryStore {
  private saves: readonly Save[] = [];

  async list(): Promise<readonly Save[]> {
    return this.saves;
  }

  async put(save: Save): Promise<void> {
    this.saves = withSave(this.saves, save);
  }
}

export function withSave(saves: readonly Save[], save: Save): readonly Save[] {
  return saves.some(({ id }) => id === save.id)
    ? saves.map((old) => (old.id === save.id ? save : old))
    : [save, ...saves];
}

export interface Return {
  /** The playlists that would change. */
  readonly changed: readonly { readonly name: string; readonly now: TrackList; readonly then: TrackList }[];
  /** Playlists that can't be put back, and why. */
  readonly left: readonly { readonly name: string; readonly why: "gone" | "local" }[];
  readonly writes: readonly Write[];
}

/**
 * What it takes to have everything as it was just before a save. Each playlist
 * that save or a later one touched returns to what it held before the first of
 * them. Playlists that none of them touched aren't looked at.
 */
export function planReturn(saves: readonly Save[], id: string, current: Lists): Return {
  const since = saves.slice(0, saves.findIndex((save) => save.id === id) + 1);
  // Newest first, so the oldest one is what stays.
  const wanted = new Map(since.flatMap(({ lists }) => lists.map((list) => [list.id, list] as const)));

  const left: { name: string; why: "gone" | "local" }[] = [];
  const back: { name: string; now: TrackList; then: TrackList }[] = [];
  for (const { id: listId, name, before } of wanted.values()) {
    const now = current.get(listId);
    const then = { id: listId, items: before.map(asItem) };
    if (!now) left.push({ name, why: "gone" });
    else if (!canRestore(now, then)) left.push({ name, why: "local" });
    else back.push({ name, now, then });
  }
  const writes = planRestore(back.map(({ now }) => now), back.map(({ then }) => then));
  const written = new Set(writes.map(({ listId }) => listId));
  return { left, writes, changed: back.filter(({ now }) => written.has(now.id)) };
}

/** Only the URI matters for putting a song back, so that's all that was kept. */
function asItem(uri: string): PlaylistItem {
  return {
    addedAt: "",
    track: { uri, kind: "song", name: "", artists: [], album: "", durationMs: 0, playable: true },
  };
}

/** Local files can't be added back or moved, so a playlist whose local files changed is left alone. */
function canRestore(current: TrackList, target: TrackList): boolean {
  const locals = ({ items }: TrackList) =>
    items.map(({ track }) => track.uri).filter((uri) => uri.startsWith("spotify:local:"));
  if (locals(current).join() !== locals(target).join()) return false;
  try {
    planRestore([current], [target]);
    return true;
  } catch {
    return false;
  }
}

const TEXT = 500;
const LIST_ID = /^[A-Za-z0-9]{1,64}$/;
const URI = /^spotify:[^\s]{1,1000}$/;

/** Checks something that claims to be a save, from the browser or from a file. */
export function isSave(value: unknown): value is Save {
  const { id, at, what, lists } = (value ?? {}) as Record<string, unknown>;
  return (
    isSaveId(id) &&
    typeof at === "string" && at.length < 40 && !Number.isNaN(Date.parse(at)) &&
    isArray(what, 1000, (line) => typeof line === "string" && line.length <= TEXT) &&
    isArray(lists, 1000, (entry) => {
      const list = (entry ?? {}) as Record<string, unknown>;
      return (
        typeof list.id === "string" && LIST_ID.test(list.id) &&
        typeof list.name === "string" && list.name.length <= TEXT &&
        isUris(list.before) &&
        (list.after === null || isUris(list.after))
      );
    })
  );
}

function isSaveId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f-]{36}$/.test(value);
}

function isUris(value: unknown): boolean {
  return isArray(value, 100_000, (uri) => typeof uri === "string" && URI.test(uri));
}

function isArray(value: unknown, most: number, check: (entry: unknown) => boolean): boolean {
  return Array.isArray(value) && value.length <= most && value.every(check);
}
