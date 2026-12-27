import { sendWrite, type TrackList, type Write } from "./plan";
import { planRestore } from "./restore";
import { LIKED_SONGS, MusicError, readAll, type MusicService, type Playlist } from "./service";
import { listsIn, sameTracks, type Projection } from "./staging";

/** A list as it was read, with what's needed to notice that it changed since. */
export interface ReadList extends TrackList {
  readonly snapshotId: string | null;
}

/** Saved before anything is written, and enough to put everything back. */
export interface Backup {
  readonly before: readonly ReadList[];
  /** The same lists once the changes were made. Null if they couldn't be read again. */
  readonly after: readonly ReadList[] | null;
}

export type Outcome =
  | { readonly status: "done"; readonly backup: Backup }
  /** Someone changed these lists in the meantime. Nothing was written. */
  | { readonly status: "outdated"; readonly listIds: readonly string[] }
  /** Some writes may have been made, and the rest weren't. */
  | { readonly status: "stopped"; readonly backup: Backup | null; readonly error: MusicError };

export type OnProgress = (done: number, total: number) => void;

export async function readList(service: MusicService, id: string): Promise<ReadList> {
  // The snapshot comes first: a change made while reading then shows up as a mismatch.
  const { snapshotId } = await service.getPlaylist(id);
  return { id, snapshotId, items: await readAll((offset) => service.listItems(id, offset)) };
}

/**
 * Sends every write of a projection, after checking that nothing changed under
 * it. That includes lists it only looked at: a song isn't added again where it
 * already was, so if it has left there since, removing it here would lose it.
 */
export async function applyProjection(
  service: MusicService,
  base: ReadonlyMap<string, ReadList>,
  { steps }: Projection,
  onProgress: OnProgress,
): Promise<Outcome> {
  const active = steps.filter(({ plan }) => plan.writes.length > 0);
  const writes = active.flatMap(({ plan }) => plan.writes);
  const written = new Set(writes.map(({ listId }) => listId));
  const used = new Set([...written, ...active.flatMap(({ change }) => listsIn(change))]);
  const read = (ids: Set<string>) => [...ids].map((id) => base.get(id)!);
  return write(service, read(used), read(written), writes, onProgress);
}

/** Puts back what a backup holds, unless the lists changed after it was made. */
export async function undo(
  service: MusicService,
  backup: Backup,
  onProgress: OnProgress,
): Promise<Outcome> {
  const { before } = backup;
  let after: readonly ReadList[];
  let writes: readonly Write[];
  try {
    after = backup.after ?? (await readAgain(service, before));
    writes = planRestore(after, before);
  } catch (error) {
    return { status: "stopped", backup, error: asMusicError(error) };
  }
  const outcome = await write(service, after, before, writes, onProgress);
  // If it couldn't even start, the backup it was given is still the one to use.
  return outcome.status === "stopped" ? { ...outcome, backup: outcome.backup ?? backup } : outcome;
}

/**
 * After an undo, lets an older backup expect the lists as they are now. A list
 * that was edited elsewhere between the two saves keeps its old entry, so that
 * undoing the older save is refused instead of wiping out that edit.
 */
export function rebase(older: Backup, undone: Backup, now: readonly ReadList[]): Backup {
  const after = older.after?.map((left) => {
    const start = undone.before.find(({ id }) => id === left.id);
    const untouched =
      start && start.snapshotId === left.snapshotId && sameTracks(start.items, left.items);
    return (untouched && now.find(({ id }) => id === left.id)) || left;
  });
  return { ...older, after: after ?? null };
}

async function write(
  service: MusicService,
  expected: readonly ReadList[],
  before: readonly ReadList[],
  writes: readonly Write[],
  onProgress: OnProgress,
): Promise<Outcome> {
  let outdated: ReadList[];
  try {
    const checks = await Promise.all(expected.map((list) => isOutdated(service, list)));
    outdated = expected.filter((_, i) => checks[i]);
  } catch (error) {
    return { status: "stopped", backup: null, error: asMusicError(error) };
  }
  if (outdated.length > 0) {
    return { status: "outdated", listIds: outdated.map(({ id }) => id) };
  }

  let failure: MusicError | null = null;
  onProgress(0, writes.length);
  for (const [i, next] of writes.entries()) {
    try {
      await sendWrite(service, next);
    } catch (error) {
      failure = asMusicError(error);
      break;
    }
    onProgress(i + 1, writes.length);
  }

  // Read again instead of assuming, because a write that failed may have arrived.
  let after: readonly ReadList[] | null = null;
  try {
    after = await readAgain(service, before);
  } catch (error) {
    failure ??= asMusicError(error);
  }
  const backup = { before, after };
  return failure ? { status: "stopped", backup, error: failure } : { status: "done", backup };
}

function readAgain(service: MusicService, lists: readonly TrackList[]): Promise<ReadList[]> {
  return Promise.all(lists.map(({ id }) => readList(service, id)));
}

async function isOutdated(service: MusicService, list: ReadList): Promise<boolean> {
  // Liked Songs has no snapshot, so compare what's in it.
  if (list.id === LIKED_SONGS) {
    return !sameTracks(list.items, (await readList(service, list.id)).items);
  }
  return (await service.getPlaylist(list.id)).snapshotId !== list.snapshotId;
}

function asMusicError(error: unknown): MusicError {
  return error instanceof MusicError
    ? error
    : new MusicError("unavailable", "Something went wrong");
}

export interface Library {
  readonly playlists: readonly Playlist[];
  readonly lists: ReadonlyMap<string, ReadList>;
}

/** Liked Songs, every playlist, and the songs in those that can be opened. */
export async function readLibrary(service: MusicService): Promise<Library> {
  const playlists = [
    await service.getPlaylist(LIKED_SONGS),
    ...(await readAll((offset) => service.listPlaylists(offset))),
  ];
  const lists = await Promise.all(
    playlists.filter(({ owned }) => owned).map(({ id }) => readList(service, id)),
  );
  return { playlists, lists: new Map(lists.map((list) => [list.id, list])) };
}
