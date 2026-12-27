import { expect, test } from "vitest";
import { DEMO_LIBRARY } from "./demo-library";
import { matcher, searchLibrary } from "./search";

const owned = DEMO_LIBRARY.playlists.filter((p) => p.owned);
const lists = new Map(owned.map((p) => [p.id, p]));
const playlists = owned.map(({ id, name, items }) => ({
  id, name, owned: true, total: items.length, snapshotId: "1",
}));
const search = (query: string) => searchLibrary(playlists, lists, query);

test("text matches from the start of a word, ignoring case and accents", () => {
  const matches = matcher(" WREN ")!;
  expect(["Odalys Wren", "wrén", "Wrench"].map(matches)).toEqual([true, true, true]);
  expect(matches("Lawrence")).toBe(false);
  expect(matcher("  ")).toBeNull();
});

test("an artist's songs count once each, wherever they are", () => {
  const { artists } = search("odalys");
  const uris = artists[0]!.tracks.map(({ uri }) => uri);
  expect(artists.map(({ name }) => name)).toEqual(["Odalys Wren"]);
  expect(new Set(uris).size).toBe(uris.length);
  expect(artists[0]!.listCount).toBeGreaterThan(1);
});

test("things that can't be moved aren't offered", () => {
  expect(search("rehearsal").songs).toEqual([]);
  expect(search("withdrawn").songs).toEqual([]);
  expect(search("garage band").artists).toEqual([]);
});

test("an empty search finds nothing, and playlists match by name", () => {
  expect(search("")).toEqual({ artists: [], songs: [], playlists: [] });
  expect(search("rainy").playlists.map(({ name }) => name)).toEqual(["Rainy day"]);
});
