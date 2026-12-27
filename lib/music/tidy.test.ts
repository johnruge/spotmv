import { expect, test } from "vitest";
import { DEMO_LIBRARY } from "./demo-library";
import { FakeMusicService } from "./fake";
import { sendWrite, type Plan, type TrackList } from "./plan";
import { LIKED_SONGS, readAll, type PlaylistItem, type Track } from "./service";
import { planRemoveDuplicates, planSort } from "./tidy";

function demo(name: string): TrackList {
  return DEMO_LIBRARY.playlists.find((p) => p.name === name)!;
}

const long = demo("Everything, all at once");
const roadTrip = demo("Road trip");
const oddsAndEnds = demo("Odds and ends");
/** Every song twice, so both removing and adding back take more than one write. */
const doubled: TrackList = { id: "doubled", items: [...long.items, ...long.items] };

function item(uri: string, track: Partial<Track> = {}, addedAt = "2025-01-01T00:00:00Z"): PlaylistItem {
  return {
    track: {
      uri, kind: "song", name: uri, artists: [], album: "", durationMs: 1, playable: true, ...track,
    },
    addedAt,
  };
}

function uris(items: readonly PlaylistItem[]): string[] {
  return items.map(({ track }) => track.uri);
}

function serviceWith(list: TrackList): FakeMusicService {
  return new FakeMusicService({
    playlists: [{ ...list, name: "Test", owned: true }],
    likedSongs: [],
  });
}

async function urisIn(service: FakeMusicService, id: string): Promise<string[]> {
  return uris(await readAll((offset) => service.listItems(id, offset)));
}

/** Runs the plan on a fresh copy of the list, and checks its counts on the way. */
async function apply(list: TrackList, plan: Plan): Promise<string[]> {
  const service = serviceWith(list);
  for (const write of plan.writes) await sendWrite(service, write);
  const result = await urisIn(service, list.id);
  for (const { before, after } of plan.counts) {
    expect([before, after]).toEqual([list.items.length, result.length]);
  }
  return result;
}

/** What the list should look like without its repeats. */
function firstCopies(list: TrackList): string[] {
  return [...new Set(uris(list.items))];
}

test("sorting a long playlist puts every track in order across two writes", async () => {
  const plan = planSort(long, "added", true);

  expect(plan.writes.map(({ kind, uris }) => [kind, uris.length])).toEqual([
    ["replace", 100],
    ["add", 44],
  ]);
  expect(await apply(long, plan)).toEqual(uris(long.items).toReversed());
});

test("sorting keeps every copy of a repeated track", async () => {
  const sorted = await apply(roadTrip, planSort(roadTrip, "title"));
  expect(sorted).not.toEqual(uris(roadTrip.items));
  expect(sorted.toSorted()).toEqual(uris(roadTrip.items).toSorted());
});

test("each sort key works both ways, and ties stay in their current order", async () => {
  const list = {
    id: "list",
    items: [
      item("a", { name: "beta", artists: ["Zed", "Abe"], durationMs: 20, released: "2017-06-09", album: "Dusk" }, "2025-03-01T00:00:00Z"),
      item("b", { name: "Alpha", artists: ["moss"], durationMs: 100, released: "2016", album: "Cove" }, "2025-01-01T00:00:00Z"),
      item("c", { name: "Beta", artists: ["Moss"], durationMs: 20, released: "2017", album: "Ash" }, "2025-02-01T00:00:00Z"),
      item("d", { name: "Élan", artists: ["Abe"], durationMs: 3, released: "2022-12-09", album: "Bay" }, "2025-02-01T00:00:00Z"),
    ],
  };
  const sorted = async (...by: [Parameters<typeof planSort>[1], boolean?]) =>
    (await apply(list, planSort(list, ...by))).join("");

  expect(await sorted("title")).toBe("bacd");
  expect(await sorted("title", true)).toBe("dacb");
  expect(await sorted("artist")).toBe("dbca");
  expect(await sorted("artist", true)).toBe("abcd");
  expect(await sorted("duration")).toBe("dacb");
  expect(await sorted("duration", true)).toBe("bacd");
  expect(await sorted("album")).toBe("cdba");
  expect(await sorted("released")).toBe("bcad");
  expect(await sorted("released", true)).toBe("dacb");
  expect(await sorted("added")).toBe("bcda");
  expect(await sorted("added", true)).toBe("acdb");
});

test("removing duplicates leaves the first copy of each song in its place", async () => {
  const plan = planRemoveDuplicates(roadTrip);

  expect(plan.counts).toEqual([{ listId: roadTrip.id, before: 28, after: 25 }]);
  expect(await apply(roadTrip, plan)).toEqual(firstCopies(roadTrip));
});

test("removing many duplicates stays within the write limit", async () => {
  const plan = planRemoveDuplicates(doubled);

  expect(plan.writes.map(({ kind, uris, position }) => [kind, uris.length, position])).toEqual([
    ["remove", 100, undefined],
    ["remove", 44, undefined],
    ["add", 100, 0],
    ["add", 44, 100],
  ]);
  expect(await apply(doubled, plan)).toEqual(firstCopies(doubled));
});

test("repeated episodes, local files and unplayable songs are left alone", async () => {
  const [song, episode, unplayable, local] = oddsAndEnds.items as [
    PlaylistItem, PlaylistItem, PlaylistItem, PlaylistItem,
  ];
  const others = [episode, unplayable, local];
  const list = { id: "list", items: [...others, song, ...others, song] };

  expect(await apply(list, planRemoveDuplicates(list))).toEqual(uris([...others, song, ...others]));
  expect(planRemoveDuplicates(oddsAndEnds).writes).toEqual([]);
});

test.each([
  ["sorting", long, planSort(long, "added", true)],
  ["removing duplicates", doubled, planRemoveDuplicates(doubled)],
])("if %s stops halfway, any missing song is in a write that wasn't made", async (_, list, plan) => {
  for (let done = 0; done < plan.writes.length; done++) {
    const service = serviceWith(list);
    for (const write of plan.writes.slice(0, done)) await sendWrite(service, write);

    const left = new Set(await urisIn(service, list.id));
    const missing = firstCopies(list).filter((uri) => !left.has(uri));
    const stillToAdd = plan.writes.slice(done).flatMap(({ uris }) => uris);
    expect(stillToAdd).toEqual(expect.arrayContaining(missing));
  }
});

test("a playlist that is already in order, or empty, isn't written to", () => {
  expect(planSort(long, "added")).toEqual({ counts: [], writes: [] });
  expect(planSort({ id: "empty", items: [] }, "title")).toEqual({ counts: [], writes: [] });
});

test("playlists with local files can't be sorted, and Liked Songs can't be tidied", () => {
  const liked = { id: LIKED_SONGS, items: DEMO_LIBRARY.likedSongs };
  expect(() => planSort(oddsAndEnds, "title")).toThrow("local files");
  expect(() => planSort(liked, "title")).toThrow("Liked Songs");
  expect(() => planRemoveDuplicates(liked)).toThrow("Liked Songs");
});
