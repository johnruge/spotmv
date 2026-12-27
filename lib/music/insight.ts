import type { TrackList } from "./plan";
import { UNAVAILABLE_URI, type Track } from "./service";

/**
 * What two playlists share, and what only one of them has. Repeats are counted once,
 * and entries Spotify no longer has a song for are left out.
 */
export interface Comparison {
  readonly both: readonly Track[];
  readonly onlyA: readonly Track[];
  readonly onlyB: readonly Track[];
}

export function compareLists(a: TrackList, b: TrackList): Comparison {
  const inA = distinct(a);
  const inB = distinct(b);
  return {
    both: [...inA.values()].filter(({ uri }) => inB.has(uri)),
    onlyA: [...inA.values()].filter(({ uri }) => !inB.has(uri)),
    onlyB: [...inB.values()].filter(({ uri }) => !inA.has(uri)),
  };
}

export interface Stats {
  /** Different songs. Podcasts aren't counted. */
  readonly songs: number;
  readonly lengthMs: number;
  /** The ones with most songs, first. Ties keep the playlist's order. */
  readonly artists: readonly { readonly name: string; readonly songs: number }[];
  /** Oldest first. Songs without a release date aren't counted. */
  readonly decades: readonly { readonly decade: number; readonly songs: number }[];
}

/** Null when there are no songs to count. */
export function statsOf(list: TrackList, artistCount = 5): Stats | null {
  const songs = [...distinct(list).values()].filter(({ kind }) => kind !== "episode");
  if (songs.length === 0) return null;

  const counts = new Map<number, number>();
  for (const { released } of songs) {
    const year = Number(released?.slice(0, 4));
    // Spotify writes 0000 when it doesn't know.
    if (!year) continue;
    const decade = Math.floor(year / 10) * 10;
    counts.set(decade, (counts.get(decade) ?? 0) + 1);
  }

  // Names are matched ignoring case, as they are everywhere else.
  const artists = new Map<string, { name: string; songs: number }>();
  for (const name of songs.flatMap((song) => song.artists)) {
    const key = name.toLowerCase();
    const artist = artists.get(key);
    artists.set(key, { name: artist?.name ?? name, songs: (artist?.songs ?? 0) + 1 });
  }

  return {
    songs: songs.length,
    lengthMs: songs.reduce((sum, { durationMs }) => sum + durationMs, 0),
    artists: [...artists.values()].toSorted((a, b) => b.songs - a.songs).slice(0, artistCount),
    decades: [...counts].map(([decade, songs]) => ({ decade, songs })).toSorted((a, b) => a.decade - b.decade),
  };
}

function distinct({ items }: TrackList): Map<string, Track> {
  return new Map(items.filter(({ track }) => track.uri !== UNAVAILABLE_URI).map(({ track }) => [track.uri, track]));
}
