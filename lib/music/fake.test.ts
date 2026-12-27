import { beforeEach, expect, test } from "vitest";
import { DEMO_LIBRARY } from "./demo-library";
import { FakeMusicService } from "./fake";
import { LIKED_SONGS, MusicError, readAll } from "./service";

let service: FakeMusicService;
beforeEach(() => {
  service = new FakeMusicService(DEMO_LIBRARY);
});

function demoPlaylist(name: string) {
  const playlist = DEMO_LIBRARY.playlists.find((p) => p.name === name)!;
  return { id: playlist.id, uris: playlist.items.map((item) => item.track.uri) };
}

async function urisIn(id: string): Promise<string[]> {
  const items = await readAll((offset) => service.listItems(id, offset));
  return items.map((item) => item.track.uri);
}

const long = demoPlaylist("Everything, all at once");
const roadTrip = demoPlaylist("Road trip");
const oddsAndEnds = demoPlaylist("Odds and ends");
const empty = demoPlaylist("New playlist");
const followed = demoPlaylist("A friend's mix");

test("a long playlist comes in pages that add up to the whole, in order", async () => {
  const first = await service.listItems(long.id);

  expect(first).toMatchObject({ total: 144, nextOffset: 100 });
  expect(first.items).toHaveLength(100);
  expect(await urisIn(long.id)).toEqual(long.uris);
});

test("adding goes to the end or a position, and changes the snapshot", async () => {
  const [a, b, c] = long.uris as [string, string, string];
  const before = await service.getPlaylist(empty.id);

  await service.addTracks(empty.id, [a, b]);
  await service.addTracks(empty.id, [c, a], 1);

  expect(await urisIn(empty.id)).toEqual([a, c, a, b]);
  expect((await service.getPlaylist(empty.id)).snapshotId).not.toBe(before.snapshotId);
});

test("removing a track removes every copy and nothing else", async () => {
  const repeated = roadTrip.uris[2]!;
  expect(roadTrip.uris.filter((uri) => uri === repeated)).toHaveLength(3);

  await service.removeTracks(roadTrip.id, [repeated]);

  expect(await urisIn(roadTrip.id)).toEqual(roadTrip.uris.filter((uri) => uri !== repeated));
});

test("replacing leaves exactly the given tracks", async () => {
  const reversed = roadTrip.uris.toReversed();
  await service.replaceTracks(roadTrip.id, reversed);
  expect(await urisIn(roadTrip.id)).toEqual(reversed);
});

test("a planned failure stops one write halfway through a series", async () => {
  const batches = [long.uris.slice(0, 100), long.uris.slice(100)] as const;
  service.failAfterWrites(1, new MusicError("quota_exceeded", "Come back tomorrow"));

  await service.addTracks(empty.id, batches[0]);
  await expect(service.addTracks(empty.id, batches[1])).rejects.toMatchObject({
    code: "quota_exceeded",
  });
  expect(await urisIn(empty.id)).toEqual(batches[0]);

  await service.addTracks(empty.id, batches[1]);
  expect(await urisIn(empty.id)).toEqual(long.uris);
});

test("Liked Songs puts new songs first and keeps one copy of each", async () => {
  const before = await urisIn(LIKED_SONGS);
  const alreadyLiked = before[5]!;
  const notLiked = long.uris[1]!;

  await service.addTracks(LIKED_SONGS, [alreadyLiked, notLiked, notLiked]);

  expect(await urisIn(LIKED_SONGS)).toEqual([notLiked, ...before]);
});

test("writes Spotify would refuse are refused and change nothing", async () => {
  const local = oddsAndEnds.uris.find((uri) => uri.startsWith("spotify:local:"))!;
  const episode = oddsAndEnds.uris.find((uri) => uri.startsWith("spotify:episode:"))!;
  const song = long.uris[1]!;
  const likedBefore = await urisIn(LIKED_SONGS);
  const refused = { code: "invalid_request" };

  await expect(service.addTracks(empty.id, long.uris.slice(0, 101))).rejects.toMatchObject(refused);
  await expect(service.addTracks(empty.id, [song, local])).rejects.toMatchObject(refused);
  await expect(service.addTracks(LIKED_SONGS, long.uris.slice(0, 51))).rejects.toMatchObject(refused);
  await expect(service.addTracks(LIKED_SONGS, [episode])).rejects.toMatchObject(refused);
  await expect(service.addTracks(LIKED_SONGS, [song], 0)).rejects.toMatchObject(refused);
  await expect(service.replaceTracks(LIKED_SONGS, [song])).rejects.toMatchObject(refused);

  expect(await urisIn(empty.id)).toEqual([]);
  expect(await urisIn(LIKED_SONGS)).toEqual(likedBefore);
});

test("a followed playlist is listed, but can't be opened or changed", async () => {
  const { items } = await service.listPlaylists();
  expect(items).toContainEqual(expect.objectContaining({ id: followed.id, owned: false }));

  await expect(service.listItems(followed.id)).rejects.toMatchObject({ code: "forbidden" });
  await expect(service.addTracks(followed.id, [long.uris[0]!])).rejects.toMatchObject({
    code: "forbidden",
  });
});

test("changes in one copy of the library don't reach another", async () => {
  await service.replaceTracks(long.id, []);
  const other = new FakeMusicService(DEMO_LIBRARY);
  expect((await other.getPlaylist(long.id)).total).toBe(144);
});
