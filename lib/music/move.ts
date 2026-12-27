import { inBatches, type Plan, type TrackList } from "./plan";
import type { Track } from "./service";

export interface MovePlan extends Plan {
  /** Tracks that won't be added because the destination has them already. */
  readonly alreadyThere: number;
}

type Matches = (track: Track) => boolean;

/** Podcast episodes, local files and unplayable songs stay where they are. */
export function canMove(track: Track): boolean {
  return track.kind === "song" && track.playable;
}

/** Matches a whole artist name, ignoring case, anywhere in a track's artist list. */
export function byArtist(artist: string): Matches {
  const wanted = artist.trim().toLowerCase();
  return (track) => track.artists.some((name) => name.toLowerCase() === wanted);
}

/** Moves the tracks that match. Every copy leaves the source, and one arrives. */
export function planMove(source: TrackList, destination: TrackList, matches: Matches): MovePlan {
  refuseSameList(source, destination);
  return plan([source], destination, matches, true);
}

/** Adds the tracks that match to the destination and leaves the source alone. */
export function planCopy(source: TrackList, destination: TrackList, matches: Matches): MovePlan {
  refuseSameList(source, destination);
  return plan([source], destination, matches, false);
}

/**
 * Gathers an artist's songs from every list given into one. The destination may
 * be among them. With `copy`, the songs also stay where they are.
 */
export function planCollectArtist(
  lists: readonly TrackList[],
  destination: TrackList,
  artist: string,
  copy = false,
): MovePlan {
  const sources = lists.filter((list) => list.id !== destination.id);
  return plan(sources, destination, byArtist(artist), !copy);
}

function plan(
  sources: readonly TrackList[],
  destination: TrackList,
  matches: Matches,
  removeFromSources: boolean,
): MovePlan {
  const found = sources.map((list) => {
    const uris = list.items
      .filter(({ track }) => canMove(track) && matches(track))
      .map(({ track }) => track.uri);
    return { list, copies: uris.length, uris: [...new Set(uris)] };
  });

  const inDestination = new Set(destination.items.map(({ track }) => track.uri));
  const wanted = [...new Set(found.flatMap(({ uris }) => uris))];
  const missing = wanted.filter((uri) => !inDestination.has(uri));
  const removals = removeFromSources ? found.filter(({ copies }) => copies > 0) : [];

  const counts = removals.map(({ list, copies }) => ({
    listId: list.id,
    before: list.items.length,
    after: list.items.length - copies,
  }));
  if (missing.length > 0) {
    const before = destination.items.length;
    counts.push({ listId: destination.id, before, after: before + missing.length });
  }

  return {
    counts,
    alreadyThere: wanted.length - missing.length,
    // Every add comes before any remove, so stopping early can leave a song in
    // two places but never in none.
    writes: [
      ...inBatches("add", destination.id, missing),
      ...removals.flatMap(({ list, uris }) => inBatches("remove", list.id, uris)),
    ],
  };
}

/** A move within one list would find every track "already there" and then remove it. */
function refuseSameList(source: TrackList, destination: TrackList): void {
  if (source.id === destination.id) {
    throw new Error("The source and destination are the same");
  }
}
