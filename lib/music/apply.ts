import { afterWrite, sendWrite, type TrackList, type Write } from "./plan";
import { planRestore, planReturnMissing } from "./restore";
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
  /** What was sent, or was about to be. Tells what the lists can hold when `after` is null. */
  readonly writes: readonly Write[];
  /** What the lists held before the first of those. Not `before` when it was an undo. */
  readonly start: readonly ReadList[];
}

export type Outcome =
  | { readonly status: "done"; readonly backup: Backup }
  /** Someone changed these lists in the meantime. Nothing was written. */
  | { readonly status: "outdated"; readonly listIds: readonly string[] }
  /** Some writes may have been made, and the rest weren't. */
  | { readonly status: "stopped"; readonly backup: Backup | null; readonly error: MusicError };

export type OnProgress = (done: number, total: number) => void;

/** Called with the lists as they are, just before the first write. If it fails, nothing is written. */
export type BeforeWriting = (lists: readonly ReadList[]) => Promise<void>;

export async function readList(service: MusicService, id: string): Promise<ReadList> {
  // The snapshot comes first: a change made while reading then shows up as a mismatch.
  return readItems(service, await service.getPlaylist(id));
}

async function readItems(
  service: MusicService,
  { id, snapshotId }: Playlist,
  fresh = false,
): Promise<ReadList> {
  return { id, snapshotId, items: await readAll((offset) => service.listItems(id, offset, fresh)) };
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
  beforeWriting?: BeforeWriting,
): Promise<Outcome> {
  const active = steps.filter(({ plan }) => plan.writes.length > 0);
  const writes = active.flatMap(({ plan }) => plan.writes);
  const written = new Set(writes.map(({ listId }) => listId));
  const used = new Set([...written, ...active.flatMap(({ change }) => listsIn(change))]);
  const read = (ids: Set<string>) => [...ids].map((id) => base.get(id)!);
  return write(service, read(used), read(written), writes, onProgress, beforeWriting);
}

/**
 * Puts back what a backup holds, unless the lists changed after it was made.
 * Playlists that were deleted since are left out of the backup it returns.
 */
export async function undo(
  service: MusicService,
  backup: Backup,
  onProgress: OnProgress,
  beforeWriting?: BeforeWriting,
): Promise<Outcome> {
  let before: readonly ReadList[];
  let after: readonly ReadList[];
  let writes: readonly Write[];
  try {
    before = await stillThere(service, backup.before);
    const read = backup.after ?? (await readAgain(service, before));
    after = before.map(({ id }) => read.find((list) => list.id === id)!);
    if (!backup.after) {
      const edited = before.filter(({ id }, i) => {
        const start = backup.start.find((list) => list.id === id);
        return !start || !couldBecome(start, backup.writes, after[i]!);
      });
      if (edited.length > 0) return { status: "outdated", listIds: edited.map(({ id }) => id) };
    }
    writes = planRestore(after, before);
  } catch (error) {
    return { status: "stopped", backup, error: asMusicError(error) };
  }
  const outcome = await write(service, after, before, writes, onProgress, beforeWriting);
  // If it couldn't even start, the backup it was given is still the one to use.
  return outcome.status === "stopped" ? { ...outcome, backup: outcome.backup ?? backup } : outcome;
}

/** Sends the writes that go back to an earlier save, worked out from these lists. */
export function goBack(
  service: MusicService,
  now: readonly ReadList[],
  writes: readonly Write[],
  onProgress: OnProgress,
  beforeWriting?: BeforeWriting,
): Promise<Outcome> {
  return write(service, now, now, writes, onProgress, beforeWriting);
}

/** Adds back what is missing without removing anything, for lists that were edited since. */
export async function returnMissing(
  service: MusicService,
  backup: Backup,
  onProgress: OnProgress,
  beforeWriting?: BeforeWriting,
): Promise<Outcome> {
  try {
    const now = await readAgain(service, await stillThere(service, backup.before));
    const writes = planReturnMissing(now, backup.before.filter(({ id }) => now.some((list) => list.id === id)));
    const outcome = await write(service, now, now, writes, onProgress, beforeWriting);
    // Keep the first backup: it is the one that has every song.
    return outcome.status === "stopped" ? { ...outcome, backup } : outcome;
  } catch (error) {
    return { status: "stopped", backup, error: asMusicError(error) };
  }
}

async function stillThere(service: MusicService, lists: readonly ReadList[]): Promise<ReadList[]> {
  const found = await Promise.all(
    lists.map(({ id }) =>
      service.getPlaylist(id).then(
        () => true,
        (error) => {
          if (error instanceof MusicError && error.code === "not_found") return false;
          throw error;
        },
      ),
    ),
  );
  return lists.filter((_, i) => found[i]);
}

/** Whether a list holds what some of the writes, from the first one on, would have left in it. */
function couldBecome(start: TrackList, writes: readonly Write[], now: TrackList): boolean {
  const found = now.items.map(({ track }) => track.uri).join();
  let uris: readonly string[] = start.items.map(({ track }) => track.uri);
  if (uris.join() === found) return true;
  return writes
    .filter(({ listId }) => listId === start.id)
    .some((next) => (uris = afterWrite(uris, next)).join() === found);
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
  beforeWriting?: BeforeWriting,
): Promise<Outcome> {
  let outdated: ReadList[];
  // Replacing deletes whatever it doesn't know about, so those are looked at song by song.
  const replaced = new Set(writes.filter(({ kind }) => kind === "replace").map(({ listId }) => listId));
  try {
    const checks = await Promise.all(expected.map((list) => isOutdated(service, list, replaced.has(list.id))));
    outdated = expected.filter((_, i) => checks[i]);
  } catch (error) {
    return { status: "stopped", backup: null, error: asMusicError(error) };
  }
  if (outdated.length > 0) {
    return { status: "outdated", listIds: outdated.map(({ id }) => id) };
  }
  const start = before.map(({ id }) => expected.find((list) => list.id === id)!);
  try {
    if (writes.length > 0) await beforeWriting?.(start);
  } catch (error) {
    return { status: "stopped", backup: null, error: asMusicError(error) };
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

  // Unknown after a failure: the last write may have arrived, and may not show yet.
  // Undo then reads the lists again, and works out how far it got.
  let after: readonly ReadList[] | null = null;
  try {
    if (!failure) after = await readSettled(service, start, writes);
  } catch (error) {
    failure = asMusicError(error);
  }
  const backup = { before, after, writes, start };
  return failure ? { status: "stopped", backup, error: failure } : { status: "done", backup };
}

function readAgain(service: MusicService, lists: readonly TrackList[]): Promise<ReadList[]> {
  return Promise.all(lists.map(({ id }) => readList(service, id)));
}

/**
 * Reads lists after every write went through. Spotify can keep showing the old
 * songs for a moment, and a backup made from those would be wrong, so this waits
 * for what was written to show up. Null if it doesn't. `start` is what they held
 * before the first write.
 */
async function readSettled(
  service: MusicService,
  start: readonly ReadList[],
  writes: readonly Write[],
): Promise<readonly ReadList[] | null> {
  const expected = start.map(({ id, items }) =>
    writes
      .filter(({ listId }) => listId === id)
      .reduce<readonly string[]>(afterWrite, items.map(({ track }) => track.uri)),
  );
  for (const pause of [0, 500, 1500]) {
    if (pause > 0) await new Promise((resolve) => setTimeout(resolve, pause));
    const now = await readAgain(service, start);
    const isSettled = now.every(({ id, items }, i) => {
      const found = items.map(({ track }) => track.uri);
      // Spotify picks the order of Liked Songs.
      const inOrder = (uris: readonly string[]) => (id === LIKED_SONGS ? [...new Set(uris)].sort() : uris).join();
      return inOrder(found) === inOrder(expected[i]!);
    });
    if (isSettled) return now;
  }
  return null;
}

async function isOutdated(service: MusicService, list: ReadList, thorough: boolean): Promise<boolean> {
  const now = await service.getPlaylist(list.id);
  if (!thorough && list.id !== LIKED_SONGS && now.snapshotId === list.snapshotId) return false;
  // Liked Songs has no snapshot, and a new name changes a playlist's, so compare what's in it.
  return !sameTracks(list.items, (await readItems(service, now, thorough)).items);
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
  const found = [
    await service.getPlaylist(LIKED_SONGS),
    ...(await readAll((offset) => service.listPlaylists(offset))),
  ];
  const lists = new Map<string, ReadList>();
  const playlists = await Promise.all(
    found.map(async (playlist) => {
      if (!playlist.owned) return playlist;
      try {
        // The list of playlists already says which version each one is at.
        lists.set(playlist.id, await readItems(service, playlist));
        return playlist;
      } catch (error) {
        // One that Spotify won't open shouldn't keep the others from showing.
        const isShut = error instanceof MusicError && ["not_found", "forbidden"].includes(error.code);
        if (!isShut || playlist.id === LIKED_SONGS) throw error;
        return { ...playlist, owned: false };
      }
    }),
  );
  return { playlists, lists };
}
