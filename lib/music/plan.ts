import { LIKED_SONGS, writeLimit, type MusicService, type PlaylistItem } from "./service";

/** A playlist, or Liked Songs, with everything in it. */
export interface TrackList {
  readonly id: string;
  readonly items: readonly PlaylistItem[];
}

/** One request to the music service, never larger than it accepts. */
export interface Write {
  /** "replace" makes the playlist contain exactly these tracks. */
  readonly kind: "add" | "remove" | "replace";
  readonly listId: string;
  readonly uris: readonly string[];
  /** Where to add, 0 being the top. Left out, tracks go at the end. */
  readonly position?: number;
}

/** What a change will do. Working it out changes nothing. */
export interface Plan {
  /** How many items each list that changes holds now, and will hold after. */
  readonly counts: readonly {
    readonly listId: string;
    readonly before: number;
    readonly after: number;
  }[];
  /** Run these in order, and stop if one fails. */
  readonly writes: readonly Write[];
}

export function sendWrite(service: MusicService, write: Write): Promise<void> {
  switch (write.kind) {
    case "add":
      return service.addTracks(write.listId, write.uris, write.position);
    case "remove":
      return service.removeTracks(write.listId, write.uris);
    case "replace":
      return service.replaceTracks(write.listId, write.uris);
  }
}

export function inBatches(
  kind: "add" | "remove",
  listId: string,
  uris: readonly string[],
): Write[] {
  const size = writeLimit(listId);
  const writes: Write[] = [];
  for (let start = 0; start < uris.length; start += size) {
    writes.push({ kind, listId, uris: uris.slice(start, start + size) });
  }
  return writes;
}

/** What a list holds after a write, by URI. */
export function afterWrite(uris: readonly string[], write: Write): readonly string[] {
  switch (write.kind) {
    case "add":
      // Liked Songs has the newest at the top.
      if (write.listId === LIKED_SONGS) return [...write.uris, ...uris];
      return uris.toSpliced(write.position ?? uris.length, 0, ...write.uris);
    case "remove":
      return uris.filter((uri) => !write.uris.includes(uri));
    case "replace":
      return write.uris;
  }
}
