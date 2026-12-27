import { expect, test } from "vitest";
import { compareLists, statsOf } from "./insight";
import type { TrackList } from "./plan";
import { UNAVAILABLE_URI, type Track } from "./service";

function list(id: string, ...tracks: (Partial<Track> & { uri: string })[]): TrackList {
  return {
    id,
    items: tracks.map((track) => ({
      track: { kind: "song", name: track.uri, artists: ["Someone"], album: "", durationMs: 1000, playable: true, ...track },
      addedAt: "2025-01-01T00:00:00Z",
    })),
  };
}

test("comparing puts each song in exactly one group, however often it repeats", () => {
  const { both, onlyA, onlyB } = compareLists(
    list("a", { uri: "1" }, { uri: "2" }, { uri: "2" }, { uri: "3" }, { uri: UNAVAILABLE_URI }),
    list("b", { uri: "3" }, { uri: "4" }, { uri: "2" }, { uri: UNAVAILABLE_URI }),
  );
  const uris = (tracks: readonly Track[]) => tracks.map(({ uri }) => uri);
  expect([uris(both), uris(onlyA), uris(onlyB)]).toEqual([["2", "3"], ["1"], ["4"]]);
});

test("stats leave out podcasts, and songs whose date isn't known from the decades", () => {
  const stats = statsOf(
    list(
      "a",
      { uri: "1", released: "2017-06-09", durationMs: 1000 },
      { uri: "2", released: "1997", durationMs: 3000, artists: ["Another", "Someone"] },
      { uri: "3", released: "0000", durationMs: 2000, playable: false },
      { uri: UNAVAILABLE_URI, durationMs: 0, kind: "local", artists: [] },
      { uri: "4", released: "2019", durationMs: 90_000, kind: "episode" },
    ),
  );
  expect(stats).toEqual({
    songs: 3,
    lengthMs: 6000,
    artists: [{ name: "Someone", songs: 3 }, { name: "Another", songs: 1 }],
    decades: [{ decade: 1990, songs: 1 }, { decade: 2010, songs: 1 }],
  });
  expect(statsOf(list("empty"))).toBeNull();
});
