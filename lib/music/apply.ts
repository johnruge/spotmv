import { sendWrite, type TrackList, type Write } from "./plan";
import { planRestore } from "./restore";
import { LIKED_SONGS, MusicError, readAll, type MusicService, type Playlist } from "./service";
import { changedLists, sameTracks, type Projection } from "./staging";

/** A list as it was read, with what's needed to notice that it changed since. */
export interface ReadList extends TrackList {
  readonly snapshotId: string | null;
}

/** Saved before anything is written, and enough to put everything back. */
export interface Backup {
  readonly before: readonly TrackList[];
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

/** Sends every write of a projection, after checking that nothing changed under it. */
export async function applyProjection(
  service: MusicService,
  base: ReadonlyMap<string, ReadList>,
  projection: Projection,
  onProgress: OnProgress,
): Promise<Outcome> {
  const writes = projection.steps.flatMap(({ plan }) => plan.writes);
  // Lists that end up as they were still get written to on the way.
  const listIds = new Set([
    ...changedLists(base, projection.lists).map(({ listId }) => listId),
    ...writes.map(({ listId }) => listId),
  ]);
  const before = [...listIds].map((id) => base.get(id)!);
  return write(service, before, before, writes, onProgress);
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

async function write(
  service: MusicService,
  expected: readonly ReadList[],
  before: readonly TrackList[],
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
    after = await readAgain(service, expected);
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
