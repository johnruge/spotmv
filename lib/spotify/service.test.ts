import { afterEach, expect, test, vi } from "vitest";
import { LIKED_SONGS, MusicError } from "@/lib/music/service";
import { canSort } from "@/lib/music/tidy";
import { createRequest, type Call } from "./request";
import { SpotifyMusicService } from "./service";

const song = (n: number) => ({
  added_at: "2025-01-01T00:00:00Z",
  item: { type: "track", uri: `spotify:track:t${n}`, name: `Song ${n}`, artists: [], album: {}, duration_ms: 1000 },
});
const playlist = (version: string) => ({
  id: "p", name: "P", snapshot_id: version, owner: { id: "me" }, items: { total: 2 },
});

/** A service whose requests are answered by `reply` and written down. */
function serviceWith(reply: (call: Call) => unknown) {
  const calls: Call[] = [];
  const service = new SpotifyMusicService(async (call) => {
    calls.push(call);
    return reply(call);
  }, "me");
  return { service, calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("an entry Spotify no longer has keeps its place, as something that can't be added back", async () => {
  const { service } = serviceWith(() => ({ items: [song(1), { added_at: "", item: null }, song(2)], total: 3 }));
  const { items } = await service.listItems("p");
  expect(items.map(({ track }) => track.kind)).toEqual(["song", "local", "song"]);
});

test("an answer that makes no sense is an error, not an empty playlist", async () => {
  const { service } = serviceWith(() => ({ total: 3 }));
  await expect(service.listItems("p")).rejects.toMatchObject({ code: "unavailable" });
});

test("songs are read again only when the playlist changed or was written to", async () => {
  let version = "1";
  const { service, calls } = serviceWith(({ path }) =>
    path.endsWith("/items") ? { items: [song(1), song(2)], total: 2 } : playlist(version),
  );
  const reads = () => calls.filter(({ method, path }) => !method && path.endsWith("/items")).length;
  const open = async () => {
    await service.getPlaylist("p");
    await service.listItems("p");
  };
  await open();
  await open();
  expect(reads()).toBe(1);
  version = "2";
  await open();
  expect(reads()).toBe(2);
  await service.removeTracks("p", ["spotify:track:t1"]);
  await open();
  expect(reads()).toBe(3);
});

test("Liked Songs is read again when a song was added on top", async () => {
  let top = 1;
  const { service, calls } = serviceWith(({ query }) => {
    const { item: track, added_at } = song(Number(query!.offset) === 0 ? top : 9);
    return { items: [{ track, added_at }], total: 60 };
  });
  const open = async () => {
    await service.listItems(LIKED_SONGS);
    await service.listItems(LIKED_SONGS, 50);
  };
  await open();
  await open();
  expect(calls).toHaveLength(3);
  top = 2;
  await open();
  expect(calls).toHaveLength(5);
});

test("songs that arrive after the playlist changed aren't kept as the new version", async () => {
  let version = "1";
  let answer: ((page: unknown) => void) | null = null;
  const { service } = serviceWith(({ path }) =>
    path.endsWith("/items") ? new Promise((resolve) => (answer = resolve)) : playlist(version),
  );
  await service.getPlaylist("p");
  const slow = service.listItems("p");
  version = "2";
  await service.getPlaylist("p");
  answer!({ items: [song(1)], total: 1 });
  await slow;

  const now = service.listItems("p");
  answer!({ items: [song(1), song(2)], total: 2 });
  expect((await now).items).toHaveLength(2);
});

test("songs missing from Spotify's answer show as a gap, so the playlist can't be sorted", async () => {
  const { service } = serviceWith(() => ({ items: [song(1)], total: 3 }));
  const { items } = await service.listItems("p");
  expect(items.map(({ track }) => track.kind)).toEqual(["song", "local", "local"]);
  expect(canSort({ id: "p", items })).toBe(false);
});

test("once the quota is used up, nothing more is sent", async () => {
  const fetch = vi.fn(async () =>
    Response.json({ error: { reason: "QUOTA_EXCEEDED" } }, { status: 429, headers: { "Retry-After": "7200" } }),
  );
  vi.stubGlobal("fetch", fetch);
  const request = createRequest(async () => "invented");

  for (let i = 0; i < 3; i += 1) {
    const error = await request({ path: "/me" }).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(MusicError);
    expect(error).toMatchObject({ code: "quota_exceeded" });
    expect(Date.parse((error as MusicError).retryAt!)).toBeGreaterThan(Date.now() + 7_000_000);
  }
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("a write that may have arrived isn't sent twice", async () => {
  const fetch = vi.fn(async () => new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", fetch);
  const request = createRequest(async () => "invented");
  await expect(request({ method: "POST", path: "/playlists/p/items", body: {} })).rejects.toMatchObject({
    code: "unavailable",
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});
