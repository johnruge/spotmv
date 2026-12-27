/**
 * Everything the app can ask of a music library. The demo and the tests use the
 * in-memory version in fake.ts. The user's own Spotify is reached through remote.ts,
 * which asks this app's server, which asks lib/spotify/service.ts.
 *
 * Each write is one request, so it either happens completely or not at all.
 * Splitting a long list into requests is up to the caller, which then knows
 * exactly how far it got if one fails.
 */
export interface MusicService {
  /** The user's playlists. Liked Songs isn't among them: ask for it by id. */
  listPlaylists(offset?: number): Promise<Page<Playlist>>;
  getPlaylist(id: string): Promise<Playlist>;
  /** `fresh` asks for what is there right now, not something read earlier. */
  listItems(id: string, offset?: number, fresh?: boolean): Promise<Page<PlaylistItem>>;

  /** Adds at `position` (0 is the top), or at the end. Liked Songs takes no position. */
  addTracks(id: string, uris: readonly string[], position?: number): Promise<void>;
  /** Removes every copy of each track. */
  removeTracks(id: string, uris: readonly string[]): Promise<void>;
  /** Makes the playlist contain exactly these tracks. Not possible for Liked Songs. */
  replaceTracks(id: string, uris: readonly string[]): Promise<void>;
}

/** Stands in for a playlist id wherever Liked Songs is meant. */
export const LIKED_SONGS = "liked";

/** Stands in for every entry whose song Spotify no longer has, so nothing is known about it. */
export const UNAVAILABLE_URI = "spotify:local:unavailable";

/** The most tracks one write may carry. */
export function writeLimit(id: string): number {
  return id === LIKED_SONGS ? 40 : 100;
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly total: number;
  /** Where the next page starts, or null on the last page. */
  readonly nextOffset: number | null;
}

export interface Playlist {
  readonly id: string;
  readonly name: string;
  /** Spotify only shares the tracks of playlists the user owns. */
  readonly owned: boolean;
  readonly total: number;
  /** Changes whenever the playlist does. Null for Liked Songs, which has none. */
  readonly snapshotId: string | null;
}

export interface PlaylistItem {
  readonly track: Track;
  /** ISO 8601. */
  readonly addedAt: string;
}

export interface Track {
  /** Two tracks are the same only if their URIs are. */
  readonly uri: string;
  readonly kind: "song" | "episode" | "local";
  readonly name: string;
  readonly artists: readonly string[];
  readonly album: string;
  readonly durationMs: number;
  /** When it came out: a year, a month or a day, such as 2017 or 2017-06-09. */
  readonly released?: string;
  readonly playable: boolean;
}

export type MusicErrorCode =
  /** Nobody is signed in, or the sign-in has ended. */
  | "signed_out"
  | "not_found"
  | "forbidden"
  | "invalid_request"
  /** Stop and don't retry. */
  | "quota_exceeded"
  /** The backup couldn't be kept, so nothing was written. */
  | "no_backup"
  | "unavailable";

export class MusicError extends Error {
  constructor(
    readonly code: MusicErrorCode,
    message: string,
    /** When it's worth trying again, if Spotify said. ISO 8601. */
    readonly retryAt?: string,
  ) {
    super(message);
    this.name = "MusicError";
  }
}

/** Follows pages to the end: `readAll((offset) => service.listItems(id, offset))`. */
export async function readAll<T>(readPage: (offset: number) => Promise<Page<T>>): Promise<T[]> {
  const all: T[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const page: Page<T> = await readPage(offset);
    all.push(...page.items);
    offset = page.nextOffset;
  }
  return all;
}
