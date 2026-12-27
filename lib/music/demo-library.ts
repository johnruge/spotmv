import type { FakeLibrary } from "./fake";
import type { PlaylistItem, Track } from "./service";

// Every artist, song, album and playlist here is invented.

const ARTISTS = [
  "Paper Lanterns Club",
  "Odalys Wren",
  "The Tin Orchard",
  "Marlow & the Tides",
  "Kestrel Avenue",
  "DJ Marzipan",
  "Juniper Static",
  "Velvet Almanac",
] as const;

/** Three albums for each artist, in the same order as ARTISTS. */
const ALBUMS = [
  ["Small Hours Lending Library", "Paper Weather", "Lights for the Walk Home"],
  ["Tidewater", "The Long Exhale", "Rooms I Kept"],
  ["Windfall", "Tin Season", "Ladders"],
  ["Low Water Mark", "Postcards from the Pier", "Undertow Etiquette"],
  ["Corner Shop Sunrise", "Avenue B-Sides", "Everyone's Awake"],
  ["Almond Disco", "Sugar Rush Hour", "Second Dessert"],
  ["Static Bloom", "Evergreen Noise", "Soft Interference"],
  ["Pages in Velvet", "Moon Tables", "A Calendar of Small Storms"],
] as const;

const FIRST_WORDS = [
  "Borrowed", "Quiet", "Copper", "Midnight", "Salted", "Folding",
  "Second", "Hollow", "Electric", "Lemon", "Distant", "Slow",
];
const SECOND_WORDS = [
  "Harbor", "Telephone", "Orchard", "Staircase", "Weather", "Satellite",
  "Kitchen", "Parade", "Window", "Highway", "Garden", "Signal",
];

/** 144 songs, shared out evenly between the artists. */
const SONGS: readonly Track[] = FIRST_WORDS.flatMap((first, i) =>
  SECOND_WORDS.map((second, j) => {
    const n = i * SECOND_WORDS.length + j;
    const artist = pick(ARTISTS, n);
    // Every ninth song has a guest, so an artist isn't always listed first.
    const guest = pick(ARTISTS, n + 3);
    return {
      uri: uri("track", n),
      kind: "song",
      name: `${first} ${second}`,
      artists: n % 9 === 0 ? [artist, guest] : [artist],
      album: pick(pick(ALBUMS, n), i),
      durationMs: 150_000 + ((n * 7_919) % 150_000),
      playable: true,
    };
  }),
);

const UNPLAYABLE: Track = {
  ...pick(SONGS, 20),
  uri: uri("track", 900),
  name: "Withdrawn Waltz",
  playable: false,
};

/** Same name and artist as a song above, but a different URI: not a duplicate. */
const REISSUE: Track = { ...pick(SONGS, 4), uri: uri("track", 901), album: "Corner Shop Sunrise (Reissue)" };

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
export const DEMO_OPEN = [id("roadtrip"), id("sunday"), id("empty")];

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
