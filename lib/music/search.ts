import { canMove } from "./move";
import type { TrackList } from "./plan";
import type { Playlist, Track } from "./service";
import type { Lists } from "./staging";

export interface ArtistMatch {
  readonly name: string;
  /** Different songs that can be moved, wherever they are. */
  readonly tracks: readonly Track[];
  /** How many lists they are spread over. */
  readonly listCount: number;
}

export interface SongMatch {
  readonly track: Track;
  /** The first list it was found in. */
  readonly listId: string;
}

export interface SearchResults {
  readonly artists: readonly ArtistMatch[];
  readonly songs: readonly SongMatch[];
  readonly playlists: readonly Playlist[];
}

const NOTHING: SearchResults = { artists: [], songs: [], playlists: [] };

/** Finds text wherever a word starts, ignoring case and accents: "wren" finds "Odalys Wren". */
export function matcher(query: string): ((text: string) => boolean) | null {
  const wanted = fold(query).trim();
  if (!wanted) return null;
  return (text) => ` ${fold(text)}`.includes(` ${wanted}`);
}

/** Matches a track by its name, album or any of its artists. */
export function matchesTrack(matches: (text: string) => boolean, track: Track): boolean {
  return matches(track.name) || matches(track.album) || track.artists.some(matches);
}

export function searchLibrary(
  playlists: readonly Playlist[],
  lists: Lists,
  query: string,
): SearchResults {
  const matches = matcher(query);
  if (!matches) return NOTHING;

  const songs = new Map<string, SongMatch>();
  for (const { id, items } of lists.values()) {
    for (const { track } of items) {
      if (canMove(track) && !songs.has(track.uri) && matches(track.name)) {
        songs.set(track.uri, { track, listId: id });
      }
    }
  }
  return {
    artists: artistsIn([...lists.values()]).filter(({ name }) => matches(name)),
    songs: [...songs.values()],
    playlists: playlists.filter(({ name }) => matches(name)),
  };
}

/** How to line up a playlist's artists. Only changes how they are shown. */
export type ArtistOrder = "songs" | "name";

export function orderArtists(artists: readonly ArtistMatch[], order: ArtistOrder): readonly ArtistMatch[] {
  return order === "songs" ? artists : artists.toSorted((a, b) => a.name.localeCompare(b.name, "en"));
}

/** Every artist with songs that can be moved, the ones with most songs first. */
export function artistsIn(lists: readonly TrackList[]): ArtistMatch[] {
  // Names are matched ignoring case, as they are when an artist is collected.
  const found = new Map<string, { name: string; tracks: Map<string, Track>; lists: Set<string> }>();
  for (const { id, items } of lists) {
    for (const { track } of items) {
      if (!canMove(track)) continue;
      for (const name of track.artists) {
        const key = name.toLowerCase();
        const artist = found.get(key) ?? { name, tracks: new Map(), lists: new Set() };
        artist.tracks.set(track.uri, track);
        artist.lists.add(id);
        found.set(key, artist);
      }
    }
  }
  return [...found.values()]
    .map(({ name, tracks, lists: { size } }) => ({
      name,
      tracks: [...tracks.values()],
      listCount: size,
    }))
    .toSorted((a, b) => b.tracks.length - a.tracks.length);
}

function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}
