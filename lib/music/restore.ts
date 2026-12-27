import { inBatches, type TrackList, type Write } from "./plan";
import { LIKED_SONGS, writeLimit } from "./service";

/**
 * The writes that put lists back to how a backup has them. Songs are added back
 * everywhere before any are removed, so stopping halfway leaves a song in two
 * places, not in none.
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
  return [...parts.flatMap(({ adds }) => adds), ...parts.flatMap(({ rest }) => rest)];
}

function restoreOne(current: TrackList, saved: TrackList): { adds: Write[]; rest: Write[] } {
  const { id } = saved;
  const wanted = saved.items.map(({ track }) => track.uri);
  const present = current.items.map(({ track }) => track.uri);
  const isWanted = new Set(wanted);
  const extra = [...new Set(present.filter((uri) => !isWanted.has(uri)))];

  if (id === LIKED_SONGS) {
    const isPresent = new Set(present);
    const missing = wanted.filter((uri) => !isPresent.has(uri));
    // The last batch sent ends up on top, so the first one goes last.
    return {
      adds: inBatches("add", id, missing).toReversed(),
      rest: inBatches("remove", id, extra),
    };
  }

  const adds = fillGaps(id, present, wanted, isWanted);
  if (adds) return { adds, rest: inBatches("remove", id, extra) };

  // What is left is in a different order, so write the whole list again.
  if ([...present, ...wanted].some((uri) => uri.startsWith("spotify:local:"))) {
    throw new Error("A playlist with local files can't be put back in order");
  }
  const first = writeLimit(id);
  return {
    adds: [],
    rest: [
      { kind: "replace", listId: id, uris: wanted.slice(0, first) },
      ...inBatches("add", id, wanted.slice(first)),
    ],
  };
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
