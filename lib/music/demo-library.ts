import { DEMO_ARTISTS } from "./demo-artists";
import type { FakeLibrary } from "./fake";
import type { PlaylistItem, Track } from "./service";

// The playlists are invented. The music in them is real: see demo-artists.ts.

const SONGS_EACH = 18;

/** 144 songs, taking one from each artist in turn, and from each of their albums in turn. */
const SONGS: readonly Track[] = Array.from({ length: SONGS_EACH * DEMO_ARTISTS.length }, (_, n) => {
  const artist = pick(DEMO_ARTISTS, n);
  const turn = Math.floor(n / DEMO_ARTISTS.length);
  const album = pick(artist.albums, turn);
  const [name, seconds, ...guests] = pick(album.songs, Math.floor(turn / artist.albums.length));
  return {
    uri: uri("track", n),
    kind: "song",
    name,
    artists: [artist.name, ...guests],
    album: album.name,
    durationMs: seconds * 1000,
    released: String(album.year),
    playable: true,
  };
});

// The awkward items are invented, so nothing untrue is said about a real artist.
const UNPLAYABLE: Track = {
  uri: uri("track", 900),
  kind: "song",
  name: "Withdrawn Waltz",
  artists: ["Garage Band Nine"],
  album: "Out of Print",
  durationMs: 187_000,
  playable: false,
};

/** Same name and artist as a song above, but a different URI: not a duplicate. */
const REISSUE: Track = { ...pick(SONGS, 4), uri: uri("track", 901), album: "DAMN. COLLECTORS EDITION." };

const EPISODE: Track = {
  uri: uri("episode", 1),
  kind: "episode",
  name: "How a Chorus Works",
  artists: [],
  album: "The Imaginary Music Podcast",
  durationMs: 1_860_000,
  playable: true,
};

const LOCAL_FILE: Track = {
  uri: "spotify:local:Garage+Band+Nine::Rehearsal+Tape:214",
  kind: "local",
  name: "Rehearsal Tape",
  artists: ["Garage Band Nine"],
  album: "",
  durationMs: 214_000,
  playable: true,
};

export const DEMO_LIBRARY: FakeLibrary = {
  playlists: [
    // Long enough to need a second page and a second write.
    { id: id("everything"), name: "Everything, all at once", owned: true, items: items(SONGS) },
    {
      id: id("roadtrip"),
      name: "Road trip",
      owned: true,
      // Two songs appear more than once.
      items: items([...SONGS.slice(0, 24), pick(SONGS, 2), REISSUE, pick(SONGS, 7), pick(SONGS, 2)]),
    },
    {
      id: id("rainyday"),
      name: "Rainy day",
      owned: true,
      items: items(SONGS.filter((_, n) => n % 6 === 1)),
    },
    {
      id: id("oddsandends"),
      name: "Odds and ends",
      owned: true,
      items: items([pick(SONGS, 30), EPISODE, UNPLAYABLE, LOCAL_FILE, pick(SONGS, 41)]),
    },
    {
      id: id("lateshift"),
      name: "Late shift",
      owned: true,
      items: items(SONGS.filter((_, n) => n % 5 === 2)),
    },
    {
      id: id("gym"),
      name: "Gym, no skips",
      owned: true,
      items: items(SONGS.filter((_, n) => n % 8 === 5 || n % 8 === 4).slice(6, 30)),
    },
    {
      id: id("sunday"),
      name: "Slow Sunday",
      owned: true,
      items: items(SONGS.filter((_, n) => n % 8 === 1 || n % 8 === 7).slice(4, 26)),
    },
    { id: id("empty"), name: "New playlist", owned: true, items: [] },
    { id: id("followed"), name: "A friend's mix", owned: false, items: items(SONGS.slice(60, 80)) },
  ],
  likedSongs: items(SONGS.filter((_, n) => n % 2 === 0)).reverse(),
};

/** The playlists the demo starts with. */
export const DEMO_OPEN = [id("roadtrip"), id("sunday"), id("rainyday"), id("empty")];

/** Items added one a day, oldest first. */
function items(tracks: readonly Track[]): PlaylistItem[] {
  return tracks.map((track, day) => ({
    track,
    addedAt: new Date(Date.UTC(2025, 0, 1 + day, 12)).toISOString(),
  }));
}

function pick<T>(from: readonly T[], n: number): T {
  return from[n % from.length]!;
}

// Ids have the same shape as Spotify's: 22 letters and digits.
function id(name: string): string {
  return `demo${name}`.padEnd(22, "0");
}

function uri(kind: "track" | "episode", n: number): string {
  return `spotify:${kind}:demo${String(n).padStart(18, "0")}`;
}
