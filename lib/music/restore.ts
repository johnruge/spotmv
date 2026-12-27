import { inBatches, type TrackList, type Write } from "./plan";
import { LIKED_SONGS, writeLimit } from "./service";

/** Writes in the order they have to run: everything that adds comes before what removes. */
interface Restore {
  readonly adds: readonly Write[];
  /** Writes a list again from the top, when filling gaps isn't enough. */
  readonly rebuild: readonly Write[];
  readonly removes: readonly Write[];
}

/**
 * The writes that put lists back to how a backup has them. Songs return to every
 * list before any leave the lists they don't belong in, so stopping halfway
 * leaves a moved song in two places, not in none.
 *
 * Liked Songs can't be put in order, so songs added back to it go to the top.
 */
export function planRestore(
  current: readonly TrackList[],
  backup: readonly TrackList[],
): Write[] {
  const now = new Map(current.map((list) => [list.id, list]));
  const parts = backup.map((saved) => {
    const list = now.get(saved.id);
    if (!list) throw new Error(`No list with id ${saved.id}`);
    return restoreOne(list, saved);
  });
  return [
    ...parts.flatMap(({ adds }) => adds),
    ...parts.flatMap(({ rebuild }) => rebuild),
    ...parts.flatMap(({ removes }) => removes),
  ];
}

/**
 * Adds back songs that a backup has and a list doesn't, at its end, and removes
 * nothing. For when a list was edited since, and putting it back would undo that.
 */
export function planReturnMissing(
  current: readonly TrackList[],
  backup: readonly TrackList[],
): Write[] {
  const now = new Map(current.map(({ id, items }) => [id, new Set(items.map(({ track }) => track.uri))]));
  return backup.flatMap(({ id, items }) => {
    const wanted = new Set(items.map(({ track }) => track.uri));
    const missing = [...wanted].filter((uri) => !now.get(id)?.has(uri) && !isLocal(uri));
    return inBatches("add", id, missing);
  });
}

function restoreOne(current: TrackList, saved: TrackList): Restore {
  const { id } = saved;
  const wanted = saved.items.map(({ track }) => track.uri);
  const present = current.items.map(({ track }) => track.uri);
  const isWanted = new Set(wanted);
  const removes = inBatches("remove", id, [...new Set(present)].filter((uri) => !isWanted.has(uri)));

  if (id === LIKED_SONGS) {
    const isPresent = new Set(present);
    const missing = wanted.filter((uri) => !isPresent.has(uri));
    // The last batch sent ends up on top, so the first one goes last.
    return { adds: inBatches("add", id, missing).toReversed(), rebuild: [], removes };
  }

  const adds = fillGaps(id, present, wanted, isWanted);
  if (adds) return { adds, rebuild: [], removes };

  // What is left is in a different order, so write the whole list again.
  if (!present.some(isLocal)) {
    const first = writeLimit(id);
    const rebuild: Write[] = [
      { kind: "replace", listId: id, uris: wanted.slice(0, first) },
      ...inBatches("add", id, wanted.slice(first)),
    ];
    return { adds: [], rebuild, removes: [] };
  }

  // Local files can't be added back, so they stay and the rest goes around them.
  const moving = new Set(present.filter((uri) => isWanted.has(uri) && !isLocal(uri)));
  const staying = present.filter((uri) => !moving.has(uri));
  const around = fillGaps(id, staying, wanted, isWanted);
  if (!around) throw new Error("The local files in this playlist were moved");
  return { adds: [], rebuild: [...inBatches("remove", id, [...moving]), ...around], removes };
}

function isLocal(uri: string): boolean {
  return uri.startsWith("spotify:local:");
}

/**
 * Adds each missing track where it used to be, leaving the others alone, which
 * keeps their dates and works around local files. Null if the tracks still
 * there aren't in their old order.
 */
function fillGaps(
  listId: string,
  present: readonly string[],
  wanted: readonly string[],
  isWanted: ReadonlySet<string>,
): Write[] | null {
  const list = [...present];
  const writes: Write[] = [];
  let run: string[] = [];
  let at = 0;

  for (const uri of wanted) {
    let next = at;
    while (next < list.length && !isWanted.has(list[next]!)) next += 1;
    if (list[next] === uri) {
      at = next + 1;
      run = [];
      continue;
    }
    if (run.length === 0 || run.length === writeLimit(listId)) {
      run = [];
      writes.push({ kind: "add", listId, uris: run, position: at });
    }
    run.push(uri);
    list.splice(at, 0, uri);
    at += 1;
  }
  return list.slice(at).some((uri) => isWanted.has(uri)) ? null : writes;
}
