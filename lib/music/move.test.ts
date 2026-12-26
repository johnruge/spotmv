import { beforeEach, expect, test } from "vitest";
import { DEMO_LIBRARY } from "./demo-library";
import { FakeMusicService } from "./fake";
import { byArtist, planCollectArtist, planCopy, planMove, type MovePlan, type TrackList } from "./move";
import { LIKED_SONGS, readAll, type Track } from "./service";

const everything = () => true;

let service: FakeMusicService;
beforeEach(() => {
  service = new FakeMusicService(DEMO_LIBRARY);
});

async function open(name: string): Promise<TrackList> {
  const id =
    name === LIKED_SONGS ? name : DEMO_LIBRARY.playlists.find((p) => p.name === name)!.id;
  return { id, items: await readAll((offset) => service.listItems(id, offset)) };
}

function uris(list: TrackList): string[] {
  return list.items.map(({ track }) => track.uri);
}

async function apply(plan: MovePlan): Promise<void> {
  for (const { kind, listId, uris } of plan.writes) {
    if (kind === "add") await service.addTracks(listId, uris);
    else await service.removeTracks(listId, uris);
  }
}

async function expectCountsToBeTrue(plan: MovePlan): Promise<void> {
  for (const { listId, after } of plan.counts) {
    expect((await service.getPlaylist(listId)).total).toBe(after);
  }
}

function song(uri: string, artists: string[]): TrackList["items"][number] {
  const track: Track = {
    uri, artists, kind: "song", name: uri, album: "", durationMs: 1, playable: true,
  };
  return { track, addedAt: "2025-01-01T00:00:00Z" };
}

test("moving takes every copy out of the source and adds one", async () => {
  const source = await open("Road trip");
  const unique = [...new Set(uris(source))];
  const plan = planMove(source, await open("New playlist"), everything);

  expect(plan.counts.map(({ before, after }) => [before, after])).toEqual([[28, 0], [0, 25]]);
  await apply(plan);
  await expectCountsToBeTrue(plan);
  expect(uris(await open("New playlist"))).toEqual(unique);
});

test("a song the destination already has is not added again, but still leaves the source", async () => {
  const source = await open("Rainy day");
  const destination = await open("Everything, all at once");
  const plan = planMove(source, destination, everything);

  expect(plan.alreadyThere).toBe(source.items.length);
  expect(plan.writes.map(({ kind }) => kind)).toEqual(["remove"]);
  await apply(plan);
  expect(uris(await open("Rainy day"))).toEqual([]);
  expect(uris(await open("Everything, all at once"))).toEqual(uris(destination));
});

test("copying changes only the destination", async () => {
  const source = await open("Road trip");
  const plan = planCopy(source, await open("New playlist"), everything);

  await apply(plan);
  await expectCountsToBeTrue(plan);
  expect(plan.counts).toHaveLength(1);
  expect(uris(await open("Road trip"))).toEqual(uris(source));
});

test("episodes, local files and unplayable songs stay in the source", async () => {
  const source = await open("Odds and ends");
  const plan = planMove(source, await open("New playlist"), everything);

  await apply(plan);
  await expectCountsToBeTrue(plan);
  expect(uris(await open("Odds and ends"))).toEqual(uris(source).slice(1, 4));
});

test.each([
  ["Everything, all at once", "New playlist", 4],
  [LIKED_SONGS, "New playlist", 3],
  ["Everything, all at once", LIKED_SONGS, 4],
])("stopping a move from %s to %s at any write loses no song", async (from, to, writeCount) => {
  for (let done = 0; done < writeCount; done++) {
    service = new FakeMusicService(DEMO_LIBRARY);
    const source = await open(from);
    const plan = planMove(source, await open(to), everything);
    expect(plan.writes).toHaveLength(writeCount);

    service.failAfterWrites(done);
    await expect(apply(plan)).rejects.toMatchObject({ code: "unavailable" });

    const left = new Set([...uris(await open(from)), ...uris(await open(to))]);
    expect(left).toEqual(new Set(uris(source)));
  }
});

test("an artist matches by whole name, ignoring case, wherever they are credited", () => {
  const matches = byArtist(" odalys WREN ");
  const credited = (...artists: string[]) => matches(song("a", artists).track);

  expect(credited("Odalys Wren")).toBe(true);
  expect(credited("Kestrel Avenue", "Odalys Wren")).toBe(true);
  expect(credited("Odalys Wren Trio")).toBe(false);
  expect(credited()).toBe(false);
});

test("collecting an artist adds each song once, then empties it from every other list", () => {
  const destination = { id: "dest", items: [song("a", ["X"])] };
  const lists = [
    { id: "one", items: [song("a", ["X"]), song("b", ["X"]), song("c", ["Y"])] },
    destination,
    { id: "two", items: [song("b", ["X"]), song("d", ["Y", "X"]), song("b", ["X"])] },
    { id: "three", items: [song("c", ["Y"])] },
  ];

  expect(planCollectArtist(lists, destination, "x")).toEqual({
    counts: [
      { listId: "one", before: 3, after: 1 },
      { listId: "two", before: 3, after: 0 },
      { listId: "dest", before: 1, after: 3 },
    ],
    alreadyThere: 1,
    writes: [
      { kind: "add", listId: "dest", uris: ["b", "d"] },
      { kind: "remove", listId: "one", uris: ["a", "b"] },
      { kind: "remove", listId: "two", uris: ["b", "d"] },
    ],
  });
});

test("a list can't be moved or copied into itself", async () => {
  const list = await open("Road trip");
  expect(() => planMove(list, list, everything)).toThrow();
  expect(() => planCopy(list, list, everything)).toThrow();
});
