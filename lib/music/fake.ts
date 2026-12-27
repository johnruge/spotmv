import {
  LIKED_SONGS,
  MusicError,
  writeLimit,
  type MusicService,
  type Page,
  type Playlist,
  type PlaylistItem,
  type Track,
} from "./service";

export interface FakeLibrary {
  readonly playlists: readonly {
    readonly id: string;
    readonly name: string;
    readonly owned: boolean;
    readonly items: readonly PlaylistItem[];
  }[];
  readonly likedSongs: readonly PlaylistItem[];
}

interface StoredPlaylist {
  id: string;
  name: string;
  owned: boolean;
  items: PlaylistItem[];
  version: number;
}

/**
 * Spotify in memory. It follows Spotify's limits and refuses what Spotify would
 * refuse, so code that works here has a fair chance of working there. Each
 * instance has its own copy of the library.
 */
export class FakeMusicService implements MusicService {
  private readonly playlists: StoredPlaylist[];
  private readonly likedSongs: StoredPlaylist;
  /** Every track in the starting library, so one can be added back by URI. */
  private readonly tracks = new Map<string, Track>();
  private plannedFailure: { writesLeft: number; error: MusicError } | null = null;

  constructor(library: FakeLibrary) {
    this.playlists = library.playlists.map((p) => ({ ...p, items: [...p.items], version: 1 }));
    this.likedSongs = {
      id: LIKED_SONGS,
      name: "Liked Songs",
      owned: true,
      items: [...library.likedSongs],
      version: 1,
    };
    for (const { items } of [...this.playlists, this.likedSongs]) {
      for (const { track } of items) this.tracks.set(track.uri, track);
    }
  }

  /**
   * Lets `count` more writes through, then fails the one after with `error`.
   * The failed write changes nothing, and writes after it work again.
   */
  failAfterWrites(count: number, error = new MusicError("unavailable", "Planned failure")): void {
    this.plannedFailure = { writesLeft: count, error };
  }

  async listPlaylists(offset = 0): Promise<Page<Playlist>> {
    return page(this.playlists.map(describe), offset, 50);
  }

  async getPlaylist(id: string): Promise<Playlist> {
    return describe(this.find(id));
  }

  async listItems(id: string, offset = 0): Promise<Page<PlaylistItem>> {
    return page(this.findOwned(id).items, offset, id === LIKED_SONGS ? 50 : 100);
  }

  async addTracks(id: string, uris: readonly string[], position?: number): Promise<void> {
    const playlist = this.findOwned(id);
    const added = this.newItems(id, uris);
    if (added.length === 0) throw new MusicError("invalid_request", "No tracks to add");

    if (id === LIKED_SONGS) {
      if (position !== undefined) {
        throw new MusicError("invalid_request", "Liked Songs can't be put in order");
      }
      // Liked Songs lists the newest first and holds each track once.
      const seen = new Set(playlist.items.map((item) => item.track.uri));
      const unseen = added.filter(({ track }) => !seen.has(track.uri) && seen.add(track.uri));
      this.write(playlist, [...unseen, ...playlist.items]);
      return;
    }

    const at = position ?? playlist.items.length;
    if (!Number.isInteger(at) || at < 0 || at > playlist.items.length) {
      throw new MusicError("invalid_request", "Position is outside the playlist");
    }
    this.write(playlist, playlist.items.toSpliced(at, 0, ...added));
  }

  async removeTracks(id: string, uris: readonly string[]): Promise<void> {
    const playlist = this.findOwned(id);
    checkWritable(id, uris);
    if (uris.length === 0) throw new MusicError("invalid_request", "No tracks to remove");
    const removed = new Set(uris);
    this.write(playlist, playlist.items.filter((item) => !removed.has(item.track.uri)));
  }

  async replaceTracks(id: string, uris: readonly string[]): Promise<void> {
    if (id === LIKED_SONGS) {
      throw new MusicError("invalid_request", "Liked Songs can't be replaced");
    }
    const playlist = this.findOwned(id);
    // Spotify keeps the date added of a track that was already there.
    const dates = new Map(playlist.items.map((item) => [item.track.uri, item.addedAt]));
    this.write(
      playlist,
      this.newItems(id, uris).map(({ track, addedAt }) => ({
        track,
        addedAt: dates.get(track.uri) ?? addedAt,
      })),
    );
  }

  /** The only place anything changes, reached once a request is known to be valid. */
  private write(playlist: StoredPlaylist, items: PlaylistItem[]): void {
    if (this.plannedFailure && this.plannedFailure.writesLeft-- === 0) {
      const { error } = this.plannedFailure;
      this.plannedFailure = null;
      throw error;
    }
    playlist.items = items;
    playlist.version += 1;
  }

  private find(id: string): StoredPlaylist {
    const playlist =
      id === LIKED_SONGS ? this.likedSongs : this.playlists.find((p) => p.id === id);
    if (!playlist) throw new MusicError("not_found", "Playlist not found");
    return playlist;
  }

  private findOwned(id: string): StoredPlaylist {
    const playlist = this.find(id);
    if (!playlist.owned) {
      throw new MusicError("forbidden", "Only the owner can open or change this playlist");
    }
    return playlist;
  }

  private newItems(id: string, uris: readonly string[]): PlaylistItem[] {
    checkWritable(id, uris);
    const addedAt = new Date().toISOString();
    return uris.map((uri) => {
      const track = this.tracks.get(uri);
      if (!track) throw new MusicError("invalid_request", "Unknown track");
      return { track, addedAt };
    });
  }
}

function checkWritable(id: string, uris: readonly string[]): void {
  if (uris.length > writeLimit(id)) {
    throw new MusicError("invalid_request", `At most ${writeLimit(id)} tracks per write`);
  }
  if (uris.some((uri) => uri.startsWith("spotify:local:"))) {
    throw new MusicError("invalid_request", "Local files can't be added or removed");
  }
  if (id === LIKED_SONGS && uris.some((uri) => !uri.startsWith("spotify:track:"))) {
    throw new MusicError("invalid_request", "Liked Songs only holds songs");
  }
}

function describe({ id, name, owned, items, version }: StoredPlaylist): Playlist {
  return {
    id,
    name,
    owned,
    total: items.length,
    snapshotId: id === LIKED_SONGS ? null : `${id}-v${version}`,
  };
}

function page<T>(all: readonly T[], offset: number, size: number): Page<T> {
  if (!Number.isInteger(offset) || offset < 0) {
    throw new MusicError("invalid_request", "Offset must be a whole number, 0 or more");
  }
  const end = offset + size;
  return {
    items: all.slice(offset, end),
    total: all.length,
    nextOffset: end < all.length ? end : null,
  };
}
