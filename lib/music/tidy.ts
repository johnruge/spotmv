import { canMove } from "./move";
import { inBatches, type Plan, type TrackList, type Write } from "./plan";
import { LIKED_SONGS, writeLimit, type PlaylistItem } from "./service";

export type SortKey = "title" | "artist" | "album" | "duration" | "released" | "added";

const NOTHING_TO_DO: Plan = { counts: [], writes: [] };

// A fixed language, so the server and every browser agree on the order.
const { compare: compareText } = new Intl.Collator("en", { sensitivity: "base" });

const COMPARE: Record<SortKey, (a: PlaylistItem, b: PlaylistItem) => number> = {
  title: (a, b) => compareText(a.track.name, b.track.name),
  artist: (a, b) => compareText(a.track.artists[0] ?? "", b.track.artists[0] ?? ""),
  album: (a, b) => compareText(a.track.album, b.track.album),
  duration: (a, b) => a.track.durationMs - b.track.durationMs,
  // Dates written this way are in order when their letters are.
  released: (a, b) => compareText(a.track.released ?? "", b.track.released ?? ""),
  added: (a, b) => Date.parse(a.addedAt) - Date.parse(b.addedAt),
};

/** Sorting writes the whole playlist again, and local files can't be added back. */
export function canSort({ id, items }: TrackList): boolean {
  return id !== LIKED_SONGS && items.every(({ track }) => track.kind !== "local");
}

/**
 * Puts a playlist in order. Tracks that tie stay in the order they are in now.
 *
 * The first write empties the playlist of everything past the first batch, so
 * save a backup first: stopping halfway leaves the rest missing.
 */
export function planSort(list: TrackList, key: SortKey, descending = false): Plan {
  refuseLikedSongs(list);
  if (!canSort(list)) {
    throw new Error("A playlist with local files can't be sorted: they can't be added back");
  }

  const direction = descending ? -1 : 1;
  const sorted = list.items.toSorted((a, b) => direction * COMPARE[key](a, b));
  if (sorted.every((item, i) => item === list.items[i])) return NOTHING_TO_DO;

  const uris = sorted.map(({ track }) => track.uri);
  const first = writeLimit(list.id);
  return {
    counts: [{ listId: list.id, before: uris.length, after: uris.length }],
    writes: [
      { kind: "replace", listId: list.id, uris: uris.slice(0, first) },
      ...inBatches("add", list.id, uris.slice(first)),
    ],
  };
}

/**
 * Leaves one copy of each repeated song, where the first one was. Episodes,
 * local files and unplayable songs are left alone.
 *
 * Spotify can only remove every copy at once, so this has to remove before it
 * adds. Save a backup first: stopping halfway leaves songs missing.
 */
export function planRemoveDuplicates(list: TrackList): Plan {
  refuseLikedSongs(list);

  const seen = new Set<string>();
  const repeated = new Set<string>();
  const kept: string[] = [];
  for (const { track } of list.items) {
    if (canMove(track) && seen.has(track.uri)) {
      repeated.add(track.uri);
    } else {
      seen.add(track.uri);
      kept.push(track.uri);
    }
  }
  if (repeated.size === 0) return NOTHING_TO_DO;

  return {
    counts: [{ listId: list.id, before: list.items.length, after: kept.length }],
    writes: [...inBatches("remove", list.id, [...repeated]), ...addBack(list.id, kept, repeated)],
  };
}

/**
 * Adds each repeated song at its final place. Going from the top down means
 * everything above that place is already right. Neighbours share a write.
 */
function addBack(listId: string, kept: readonly string[], repeated: ReadonlySet<string>): Write[] {
  const writes: Write[] = [];
  let run: string[] = [];
  kept.forEach((uri, position) => {
    if (!repeated.has(uri)) {
      run = [];
      return;
    }
    if (run.length === 0 || run.length === writeLimit(listId)) {
      run = [];
      writes.push({ kind: "add", listId, uris: run, position });
    }
    run.push(uri);
  });
  return writes;
}

/** Liked Songs can't be put in order, and never holds a song twice. */
function refuseLikedSongs(list: TrackList): void {
  if (list.id === LIKED_SONGS) {
    throw new Error("Liked Songs can't be sorted or have duplicates");
  }
}
