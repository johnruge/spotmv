import { beforeEach, expect, test } from "vitest";
import { applyProjection, readLibrary, readList, rebase, returnMissing, undo, type Backup, type ReadList } from "./apply";
import { DEMO_LIBRARY } from "./demo-library";
import { FakeMusicService } from "./fake";
import { planRestore } from "./restore";
import { LIKED_SONGS, MusicError } from "./service";
import { changedLists, project, type Change, type StagedChange } from "./staging";

const id = (name: string) => DEMO_LIBRARY.playlists.find((p) => p.name === name)!.id;
const LONG = id("Everything, all at once");
const ROAD_TRIP = id("Road trip");
const RAINY_DAY = id("Rainy day");
const ODDS = id("Odds and ends");
const EMPTY = id("New playlist");

const ignore = () => {};
type Contents = Record<string, string[]>;

let service: FakeMusicService;
let base: ReadonlyMap<string, ReadList>;
beforeEach(async () => {
  service = new FakeMusicService(DEMO_LIBRARY);
  base = (await readLibrary(service)).lists;
});

function staged(...changes: Change[]): StagedChange[] {
  return changes.map((change, i) => ({ ...change, id: i, at: "2026-01-01T00:00:00Z" }));
}

function urisOf(lists: Iterable<{ id: string; items: ReadList["items"] }>): Contents {
  return Object.fromEntries(
    [...lists].map((list) => [list.id, list.items.map(({ track }) => track.uri)]),
  );
}

async function contents(): Promise<Contents> {
  return urisOf((await readLibrary(service)).lists.values());
}

const inList = (listId: string) => base.get(listId)!.items.map(({ track }) => track.uri);

/** One of everything, with changes that depend on earlier ones. */
function busyDay(): StagedChange[] {
  return staged(
    { kind: "move", from: ROAD_TRIP, to: EMPTY, uris: inList(ROAD_TRIP).slice(0, 5) },
    { kind: "collect", artist: "odalys wren", to: RAINY_DAY, copy: false },
    { kind: "sort", listId: LONG, key: "duration", descending: true },
    { kind: "dedupe", listId: ROAD_TRIP },
    { kind: "move", from: EMPTY, to: LIKED_SONGS, uris: inList(ROAD_TRIP).slice(0, 5) },
    { kind: "copy", from: ODDS, to: EMPTY, uris: inList(ODDS) },
    { kind: "move", from: LONG, to: LIKED_SONGS, uris: inList(LONG).slice(0, 120) },
    { kind: "collect", artist: "DJ Marzipan", to: ODDS, copy: true },
  );
}

test("the preview is exactly what the service holds once the changes are made", async () => {
  const projection = project(base, busyDay());
  const outcome = await applyProjection(service, base, projection, ignore);

  expect(outcome.status).toBe("done");
  expect(await contents()).toEqual(urisOf(projection.lists.values()));
  for (const { listId, after } of changedLists(base, projection.lists)) {
    expect((await service.getPlaylist(listId)).total).toBe(after);
  }
});

test("previewing writes nothing and leaves the lists it was given alone", async () => {
  const before = await contents();
  project(base, busyDay());
  expect(await contents()).toEqual(before);
  expect(urisOf(base.values())).toEqual(before);
});

test("taking out an earlier change replans the later ones", () => {
  const uris = inList(ROAD_TRIP).slice(0, 2);
  const [first, second] = staged(
    { kind: "move", from: ROAD_TRIP, to: EMPTY, uris },
    { kind: "move", from: EMPTY, to: ODDS, uris },
  ) as [StagedChange, StagedChange];

  expect(project(base, [first, second]).steps.map(({ songs }) => songs)).toEqual([2, 2]);
  const without = project(base, [second]);
  expect(without.steps[0]).toMatchObject({ songs: 0, plan: { writes: [] } });
  expect(changedLists(base, without.lists)).toEqual([]);
});

test("songs the destination already has are counted, not added", () => {
  const { steps } = project(
    base,
    staged({ kind: "move", from: RAINY_DAY, to: LONG, uris: inList(RAINY_DAY) }),
  );
  expect(steps[0]).toMatchObject({ songs: 24, alreadyThere: 24 });
});

test("undo puts back every song, and every playlist in its old order", async () => {
  const before = await contents();
  const outcome = await applyProjection(service, base, project(base, busyDay()), ignore);
  await undo(service, (outcome as { backup: Backup }).backup, ignore);

  const after = await contents();
  // Liked Songs can't be put in order, so only what it holds is the same.
  expect(after[LIKED_SONGS]!.toSorted()).toEqual(before[LIKED_SONGS]!.toSorted());
  expect({ ...after, [LIKED_SONGS]: [] }).toEqual({ ...before, [LIKED_SONGS]: [] });
});

test("stopping after any write keeps every playlist song in reach, and undo restores it", async () => {
  const before = await contents();
  const count = project(base, busyDay()).steps.flatMap(({ plan }) => plan.writes).length;
  expect(count).toBeGreaterThan(10);

  for (let done = 0; done < count; done++) {
    service = new FakeMusicService(DEMO_LIBRARY);
    const lists = (await readLibrary(service)).lists;
    service.failAfterWrites(done);
    const outcome = await applyProjection(service, lists, project(lists, busyDay()), ignore);
    expect(outcome.status).toBe("stopped");

    const { backup } = outcome as { backup: Backup };
    expect((await undo(service, backup, ignore)).status).toBe("done");
    const after = await contents();
    expect({ ...after, [LIKED_SONGS]: [] }).toEqual({ ...before, [LIKED_SONGS]: [] });
    expect(after[LIKED_SONGS]!.toSorted()).toEqual(before[LIKED_SONGS]!.toSorted());
  }
});

test("an undo that stops halfway can be tried again, and never leaves a moved song nowhere", async () => {
  const uris = inList(LONG);
  const change = staged({ kind: "move", from: LONG, to: EMPTY, uris });
  const outcome = await applyProjection(service, base, project(base, change), ignore);

  let { backup } = outcome as { backup: Backup };
  for (const writes of [0, 1, 1]) {
    service.failAfterWrites(writes);
    const stopped = await undo(service, backup, ignore);
    expect(stopped.status).toBe("stopped");
    backup = (stopped as { backup: Backup }).backup;
    const now = await contents();
    expect(new Set([...now[LONG]!, ...now[EMPTY]!])).toEqual(new Set(uris));
  }
  await undo(service, backup, ignore);
  expect(await contents()).toEqual(urisOf(base.values()));
});

test.each([RAINY_DAY, LIKED_SONGS])(
  "nothing is written if %s changed since it was read",
  async (changed) => {
    const uris = inList(changed).slice(0, 3);
    const projection = project(base, staged({ kind: "move", from: changed, to: EMPTY, uris }));
    await service.removeTracks(changed, [uris[0]!]);
    const before = await contents();

    expect(await applyProjection(service, base, projection, ignore)).toEqual({
      status: "outdated",
      listIds: [changed],
    });
    expect(await contents()).toEqual(before);
  },
);

test("undo refuses to overwrite changes made after it", async () => {
  const uris = inList(RAINY_DAY).slice(0, 3);
  const projection = project(base, staged({ kind: "move", from: RAINY_DAY, to: EMPTY, uris }));
  const outcome = await applyProjection(service, base, projection, ignore);
  await service.addTracks(EMPTY, [inList(LONG)[5]!]);

  const { backup } = outcome as { backup: Backup };
  expect(await undo(service, backup, ignore)).toEqual({ status: "outdated", listIds: [EMPTY] });
});

test("if the lists can't be read again after a failure, undo reads them first", async () => {
  const uris = inList(RAINY_DAY).slice(0, 3);
  const projection = project(base, staged({ kind: "move", from: RAINY_DAY, to: EMPTY, uris }));
  service.failAfterWrites(1);
  const listItems = service.listItems.bind(service);
  service.listItems = async () => {
    throw new MusicError("unavailable", "Offline");
  };
  const outcome = await applyProjection(service, base, projection, ignore);
  expect(outcome).toMatchObject({ status: "stopped", backup: { after: null } });

  service.listItems = listItems;
  await undo(service, (outcome as { backup: Backup }).backup, ignore);
  expect(await contents()).toEqual(urisOf(base.values()));
});

test("restoring works around local files and keeps the dates of songs that stayed", async () => {
  const uris = inList(ODDS);
  await service.removeTracks(ODDS, [uris[0]!, uris[4]!]);
  const current = await readList(service, ODDS);
  const writes = planRestore([current], [base.get(ODDS)!]);

  expect(writes).toEqual([
    { kind: "add", listId: ODDS, uris: [uris[0]], position: 0 },
    { kind: "add", listId: ODDS, uris: [uris[4]], position: 4 },
  ]);
});

test("a song isn't taken out of its playlist if the one that had it already has lost it", async () => {
  const uris = [inList(RAINY_DAY)[0]!];
  const projection = project(base, staged({ kind: "move", from: RAINY_DAY, to: LONG, uris }));
  expect(projection.steps[0]!.alreadyThere).toBe(1);
  await service.removeTracks(LONG, uris);

  const outcome = await applyProjection(service, base, projection, ignore);
  expect(outcome).toEqual({ status: "outdated", listIds: [LONG] });
  expect((await contents())[RAINY_DAY]).toContain(uris[0]);
});

test("undoing twice is refused if a playlist was edited between the two saves", async () => {
  async function save(uri: string) {
    const { lists } = await readLibrary(service);
    const change = staged({ kind: "copy", from: LONG, to: EMPTY, uris: [uri] });
    const outcome = await applyProjection(service, lists, project(lists, change), ignore);
    return (outcome as { backup: Backup }).backup;
  }
  async function undoBoth(first: Backup, second: Backup) {
    const undone = (await undo(service, second, ignore)) as { backup: Backup };
    return undo(service, rebase(first, second, undone.backup.after!), ignore);
  }
  const [a, b, c] = inList(LONG) as [string, string, string];

  expect(await undoBoth(await save(a), await save(b))).toMatchObject({ status: "done" });
  expect((await contents())[EMPTY]).toEqual([]);

  const first = await save(a);
  await service.addTracks(EMPTY, [c]);
  expect(await undoBoth(first, await save(b))).toMatchObject({ status: "outdated" });
  expect((await contents())[EMPTY]).toEqual([a, c]);
});

test("an undo that stops halfway keeps a moved song somewhere, even if its playlist was sorted", async () => {
  // The destination comes first in the library, and the source has to be rebuilt.
  const uris = inList(RAINY_DAY).filter((uri) => !inList(ROAD_TRIP).includes(uri)).slice(0, 1);
  const outcome = await applyProjection(
    service,
    base,
    project(
      base,
      staged(
        { kind: "move", from: RAINY_DAY, to: ROAD_TRIP, uris },
        { kind: "sort", listId: RAINY_DAY, key: "duration", descending: true },
      ),
    ),
    ignore,
  );
  service.failAfterWrites(1);
  await undo(service, (outcome as { backup: Backup }).backup, ignore);

  const now = await contents();
  expect([...now[RAINY_DAY]!, ...now[ROAD_TRIP]!]).toContain(uris[0]);
});

test("undo puts songs back in order around a local file", async () => {
  const uris = [inList(ODDS)[0]!];
  const changes = staged(
    { kind: "move", from: ODDS, to: EMPTY, uris },
    { kind: "move", from: EMPTY, to: ODDS, uris },
  );
  const outcome = await applyProjection(service, base, project(base, changes), ignore);
  expect((await contents())[ODDS]).not.toEqual(inList(ODDS));

  await undo(service, (outcome as { backup: Backup }).backup, ignore);
  expect(await contents()).toEqual(urisOf(base.values()));
});

test("a change that no longer fits is left out instead of breaking the rest", () => {
  const uris = inList(RAINY_DAY).slice(0, 2);
  const lists = new Map(base);
  lists.delete(EMPTY);
  const { steps } = project(
    lists,
    staged(
      { kind: "sort", listId: ODDS, key: "title", descending: false },
      { kind: "move", from: RAINY_DAY, to: EMPTY, uris },
      { kind: "move", from: RAINY_DAY, to: ROAD_TRIP, uris },
    ),
  );
  expect(steps.map(({ songs }) => songs)).toEqual([0, 0, 2]);
});

test("songs a stopped change left out can be added back after someone else's edit", async () => {
  const change = staged({ kind: "dedupe", listId: ROAD_TRIP });
  service.failAfterWrites(1);
  const outcome = await applyProjection(service, base, project(base, change), ignore);
  const { backup } = outcome as { backup: Backup };
  const added = inList(LONG)[90]!;
  await service.addTracks(ROAD_TRIP, [added]);

  expect(await undo(service, backup, ignore)).toMatchObject({ status: "outdated" });
  expect(await returnMissing(service, backup, ignore)).toMatchObject({ status: "done" });
  expect(new Set((await contents())[ROAD_TRIP])).toEqual(new Set([...inList(ROAD_TRIP), added]));
});

test("an edit made while the lists couldn't be read isn't undone", async () => {
  const uris = inList(LONG).slice(0, 1);
  const projection = project(base, staged({ kind: "copy", from: LONG, to: EMPTY, uris }));
  const listItems = service.listItems.bind(service);
  service.listItems = async () => {
    throw new MusicError("unavailable", "Offline");
  };
  const { backup } = (await applyProjection(service, base, projection, ignore)) as { backup: Backup };
  service.listItems = listItems;
  await service.addTracks(EMPTY, [inList(LONG)[9]!]);

  expect(await undo(service, backup, ignore)).toEqual({ status: "outdated", listIds: [EMPTY] });
});

test("undo still brings songs back when the playlist they went to was deleted", async () => {
  const uris = inList(RAINY_DAY).slice(0, 2);
  const projection = project(base, staged({ kind: "move", from: RAINY_DAY, to: EMPTY, uris }));
  const { backup } = (await applyProjection(service, base, projection, ignore)) as { backup: Backup };
  const getPlaylist = service.getPlaylist.bind(service);
  service.getPlaylist = async (listId) => {
    if (listId === EMPTY) throw new MusicError("not_found", "Playlist not found");
    return getPlaylist(listId);
  };

  expect(await undo(service, backup, ignore)).toMatchObject({ status: "done" });
  expect((await readList(service, RAINY_DAY)).items.map(({ track }) => track.uri)).toEqual(inList(RAINY_DAY));
});

test("a write that failed but arrived can still be undone", async () => {
  const arrives = new (class extends FakeMusicService {
    lost = false;
    override async replaceTracks(...args: Parameters<FakeMusicService["replaceTracks"]>): Promise<void> {
      await super.replaceTracks(...args);
      if (!this.lost) {
        this.lost = true;
        throw new MusicError("unavailable", "The answer got lost");
      }
    }
  })(DEMO_LIBRARY);
  const { lists } = await readLibrary(arrives);
  const change = staged({ kind: "sort", listId: LONG, key: "title", descending: false });
  const outcome = await applyProjection(arrives, lists, project(lists, change), ignore);
  expect(outcome.status).toBe("stopped");
  // The sort had cut the playlist to its first 100 songs.
  expect((await readList(arrives, LONG)).items).toHaveLength(100);

  const { backup } = outcome as { backup: Backup };
  expect((await undo(arrives, backup, ignore)).status).toBe("done");
  const now = (await readList(arrives, LONG)).items.map(({ track }) => track.uri);
  expect(now).toEqual(inList(LONG));
});
