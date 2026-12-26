import { writeLimit, type PlaylistItem, type Track } from "./service";

/** A playlist, or Liked Songs, with everything in it. */
export interface TrackList {
  readonly id: string;
  readonly items: readonly PlaylistItem[];
}

/** One request to the music service, never larger than it accepts. */
export interface Write {
  readonly kind: "add" | "remove";
  readonly listId: string;
  readonly uris: readonly string[];
}

/** What a move or copy will do. Working it out changes nothing. */
export interface MovePlan {
  /** How many items each list that changes holds now, and will hold after. */
  readonly counts: readonly {
    readonly listId: string;
    readonly before: number;
    readonly after: number;
  }[];
  /** Tracks that won't be added because the destination has them already. */
  readonly alreadyThere: number;
  /** Run these in order, and stop if one fails. */
  readonly writes: readonly Write[];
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

/** Moves an artist's songs from every list given into one. The destination may be among them. */
export function planCollectArtist(
  lists: readonly TrackList[],
  destination: TrackList,
  artist: string,
): MovePlan {
  const sources = lists.filter((list) => list.id !== destination.id);
  return plan(sources, destination, byArtist(artist), true);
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

function inBatches(kind: Write["kind"], listId: string, uris: readonly string[]): Write[] {
  const size = writeLimit(listId);
  const writes: Write[] = [];
  for (let start = 0; start < uris.length; start += size) {
    writes.push({ kind, listId, uris: uris.slice(start, start + size) });
  }
  return writes;
}
