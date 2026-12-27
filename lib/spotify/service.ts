import {
  LIKED_SONGS,
  MusicError,
  type MusicService,
  type Page,
  type Playlist,
  type PlaylistItem,
  type Track,
  UNAVAILABLE_URI,
} from "@/lib/music/service";
import type { SpotifyRequest } from "./request";

/** Spotify can keep showing the old songs for a moment after a write. */
const SETTLING = 10_000;

const ARRIVING = 3_000;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Stands in for an entry whose song Spotify no longer has. Like a local file, it can't be added back. */
const UNAVAILABLE: Track = {
  uri: UNAVAILABLE_URI,
  kind: "local",
  name: "No longer on Spotify",
  artists: [],
  album: "",
  durationMs: 0,
  playable: false,
};

interface Kept {
  readonly version: string;
  readonly pages: Map<number, Page<PlaylistItem>>;
}

/**
 * The real Spotify. It remembers songs it has read, in memory only, for as long
 * as Spotify says the playlist is unchanged. Whether it changed is always asked.
 */
export class SpotifyMusicService implements MusicService {
  private readonly versions = new Map<string, string>();
  private readonly kept = new Map<string, Kept>();
  private readonly wroteAt = new Map<string, number>();

  constructor(
    private readonly request: SpotifyRequest,
    readonly userId: string,
  ) {}

  async listPlaylists(offset = 0): Promise<Page<Playlist>> {
    const answer = await this.request({
      path: "/me/playlists",
      query: { limit: "50", offset: String(offset) },
    });
    // Spotify sometimes leaves an empty entry where a playlist was removed.
    return readPage(answer, offset, 50, (entry) => (entry ? this.toPlaylist(entry) : null));
  }

  async getPlaylist(id: string): Promise<Playlist> {
    if (id === LIKED_SONGS) {
      const answer = await this.request({ path: "/me/tracks", query: { limit: "1" } });
      const { total } = readPage(answer, 0, 1, toItem);
      return { id, name: "Liked Songs", owned: true, total, snapshotId: null };
    }
    const fields = "id,name,snapshot_id,owner(id),items(total)";
    return this.toPlaylist(await this.request({ path: `/playlists/${id}`, query: { fields } }));
  }

  async listItems(id: string, offset = 0, fresh = false): Promise<Page<PlaylistItem>> {
    const liked = id === LIKED_SONGS;
    const kept = this.kept.get(id);
    // Liked Songs has no version, so its first page is always read to work one out.
    if (!fresh && !(liked && offset === 0) && kept && kept.version === this.versions.get(id)) {
      const page = kept.pages.get(offset);
      if (page) return page;
    }

    const version = this.versions.get(id);
    const limit = liked ? 50 : 100;
    const query = { limit: String(limit), offset: String(offset) };
    const answer = await this.request(
      liked
        ? { path: "/me/tracks", query }
        : { path: `/playlists/${id}/items`, query: { ...query, additional_types: "track,episode" } },
    );
    const page = padded(readPage(answer, offset, limit, toItem), offset, limit);
    if (liked && offset === 0) {
      // New songs go on top, so any change shows up here or in the total.
      const top = page.items.map(({ track, addedAt }) => track.uri + addedAt);
      this.versions.set(id, [page.total, ...top].join());
    } else if (this.versions.get(id) !== version) {
      // It changed while this was on its way, so there is no telling which version this is.
      return page;
    }
    this.keep(id, offset, page);
    return page;
  }

  async addTracks(id: string, uris: readonly string[], position?: number): Promise<void> {
    await this.write(
      id,
      id === LIKED_SONGS
        ? { method: "PUT", path: "/me/library", query: { uris: uris.join() } }
        : { method: "POST", path: `/playlists/${id}/items`, body: { uris, position } },
    );
  }

  async removeTracks(id: string, uris: readonly string[]): Promise<void> {
    await this.write(
      id,
      id === LIKED_SONGS
        ? { method: "DELETE", path: "/me/library", query: { uris: uris.join() } }
        : { method: "DELETE", path: `/playlists/${id}/items`, body: { items: uris.map((uri) => ({ uri })) } },
    );
  }

  async replaceTracks(id: string, uris: readonly string[]): Promise<void> {
    if (id === LIKED_SONGS) throw new MusicError("invalid_request", "Liked Songs can't be replaced");
    await this.write(id, { method: "PUT", path: `/playlists/${id}/items`, body: { uris } });
  }

  private async write(id: string, call: Parameters<SpotifyRequest>[0]): Promise<void> {
    try {
      await this.request(call);
    } catch (error) {
      // It may have arrived all the same, and then takes a moment to show.
      if (error instanceof MusicError && error.code === "unavailable") await pause(ARRIVING);
      throw error;
    } finally {
      // Even a write that failed may have arrived.
      this.kept.delete(id);
      this.wroteAt.set(id, Date.now());
    }
  }

  private keep(id: string, offset: number, page: Page<PlaylistItem>): void {
    const version = this.versions.get(id);
    if (version === undefined || Date.now() - (this.wroteAt.get(id) ?? 0) < SETTLING) return;
    const kept = this.kept.get(id);
    if (kept?.version === version) kept.pages.set(offset, page);
    else this.kept.set(id, { version, pages: new Map([[offset, page]]) });
  }

  private toPlaylist(value: unknown): Playlist {
    const { id, name, snapshot_id: snapshotId, owner, items } = asRecord(value);
    if (typeof id !== "string" || typeof snapshotId !== "string") throw unreadable();
    this.versions.set(id, snapshotId);
    return {
      id,
      name: typeof name === "string" && name ? name : "Untitled",
      owned: asRecord(owner).id === this.userId,
      total: Number(asRecord(items ?? {}).total ?? 0),
      snapshotId,
    };
  }
}

/** Anything that doesn't look right is an error, never an empty playlist. */
function readPage<T>(
  value: unknown,
  offset: number,
  limit: number,
  read: (entry: unknown) => T | null | undefined,
): Page<T> {
  const { items, total } = asRecord(value);
  if (!Array.isArray(items) || typeof total !== "number") throw unreadable();
  const end = offset + limit;
  return {
    items: items.map(read).filter((item): item is T => !!item),
    total,
    nextOffset: end < total ? end : null,
  };
}

/**
 * If Spotify sends fewer songs than it says there are, the gap shows as songs
 * that can't be added back. A playlist with those is never sorted, which would
 * delete whatever wasn't seen.
 */
function padded(page: Page<PlaylistItem>, offset: number, limit: number): Page<PlaylistItem> {
  const missing = Math.min(limit, page.total - offset) - page.items.length;
  if (missing <= 0) return page;
  return { ...page, items: [...page.items, ...Array(missing).fill({ addedAt: "", track: UNAVAILABLE })] };
}

function toItem(value: unknown): PlaylistItem {
  const entry = asRecord(value);
  // Playlists call it "item" and Liked Songs calls it "track".
  const found = entry.item ?? entry.track;
  return { addedAt: String(entry.added_at ?? ""), track: found ? toTrack(asRecord(found)) : UNAVAILABLE };
}

function toTrack(track: Record<string, unknown>): Track {
  const { uri, type } = track;
  if (typeof uri !== "string") throw unreadable();
  const isEpisode = type === "episode";
  const album = asRecord((isEpisode ? track.show : track.album) ?? {});
  const artists = Array.isArray(track.artists) ? track.artists : [];
  const released = isEpisode ? track.release_date : album.release_date;
  return {
    uri,
    kind: track.is_local || uri.startsWith("spotify:local:") ? "local" : isEpisode ? "episode" : "song",
    name: String(track.name ?? ""),
    artists: artists.map((artist) => String(asRecord(artist).name ?? "")).filter(Boolean),
    album: String(album.name ?? ""),
    durationMs: Number(track.duration_ms ?? 0),
    ...(typeof released === "string" && { released }),
    playable: track.is_playable !== false,
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null) throw unreadable();
  return value as Record<string, unknown>;
}

function unreadable(): MusicError {
  return new MusicError("unavailable", "Spotify's answer wasn't in the expected form");
}
