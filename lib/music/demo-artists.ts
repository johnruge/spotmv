/**
 * Real artists and songs for the demo to use. The titles, guests and lengths come
 * from MusicBrainz, which puts them in the public domain (CC0). Nothing here is
 * from Spotify, and the playlists and ids built from it are made up.
 */
export interface DemoArtist {
  readonly name: string;
  readonly albums: readonly { readonly name: string; readonly year: number; readonly songs: readonly DemoSong[] }[];
}

/** Title, length in seconds, and any guests. */
export type DemoSong = readonly [title: string, seconds: number, ...guests: string[]];

export const DEMO_ARTISTS: readonly DemoArtist[] = [
  {
    name: "Frank Ocean",
    albums: [
      {
        name: "channel ORANGE",
        year: 2012,
        songs: [
          ["Thinkin Bout You", 200],
          ["Sierra Leone", 148],
          ["Sweet Life", 262],
          ["Super Rich Kids", 304, "Earl Sweatshirt"],
          ["Pilot Jones", 184],
          ["Pyramids", 593],
          ["Lost", 234],
          ["Bad Religion", 175],
          ["Pink Matter", 268, "André 3000"],
        ],
      },
      {
        name: "Blonde",
        year: 2016,
        songs: [
          ["Nikes", 314],
          ["Ivy", 249],
          ["Pink + White", 185],
          ["Solo", 257],
          ["Skyline To", 185],
          ["Self Control", 250],
          ["Nights", 307],
          ["White Ferrari", 249],
          ["Godspeed", 178],
        ],
      },
    ],
  },
  {
    name: "SZA",
    albums: [
      {
        name: "Ctrl",
        year: 2017,
        songs: [
          ["Supermodel", 181],
          ["Love Galore", 275, "Travis Scott"],
          ["Doves in the Wind", 266, "Kendrick Lamar"],
          ["Drew Barrymore", 231],
          ["Prom", 196],
          ["The Weekend", 272],
          ["Garden (Say It Like Dat)", 208],
          ["Broken Clocks", 231],
          ["20 Something", 198],
        ],
      },
      {
        name: "SOS",
        year: 2022,
        songs: [
          ["Kill Bill", 154],
          ["Seek & Destroy", 204],
          ["Low", 181],
          ["Blind", 151],
          ["Snooze", 202],
          ["Gone Girl", 244],
          ["Nobody Gets Me", 181],
          ["Shirt", 182],
          ["Good Days", 278],
        ],
      },
    ],
  },
  {
    name: "Radiohead",
    albums: [
      {
        name: "In Rainbows",
        year: 2007,
        songs: [
          ["15 Step", 238],
          ["Bodysnatchers", 242],
          ["Nude", 255],
          ["Weird Fishes/Arpeggi", 318],
          ["All I Need", 229],
          ["Reckoner", 290],
          ["House of Cards", 328],
          ["Jigsaw Falling Into Place", 249],
          ["Videotape", 283],
        ],
      },
      {
        name: "OK Computer",
        year: 1997,
        songs: [
          ["Airbag", 284],
          ["Paranoid Android", 383],
          ["Subterranean Homesick Alien", 268],
          ["Exit Music (for a Film)", 265],
          ["Let Down", 299],
          ["Karma Police", 262],
          ["Climbing Up the Walls", 285],
          ["No Surprises", 229],
          ["Lucky", 260],
        ],
      },
    ],
  },
  {
    name: "Tame Impala",
    albums: [
      {
        name: "Currents",
        year: 2015,
        songs: [
          ["Let It Happen", 466],
          ["The Moment", 255],
          ["Yes I’m Changing", 270],
          ["Eventually", 319],
          ["The Less I Know the Better", 218],
          ["Past Life", 227],
          ["’Cause I’m a Man", 241],
          ["Reality in Motion", 252],
          ["New Person, Same Old Mistakes", 362],
        ],
      },
      {
        name: "The Slow Rush",
        year: 2020,
        songs: [
          ["One More Year", 322],
          ["Instant Destiny", 193],
          ["Borderline", 237],
          ["Posthumous Forgiveness", 366],
          ["Breathe Deeper", 372],
          ["On Track", 301],
          ["Lost in Yesterday", 249],
          ["Is It True", 238],
          ["It Might Be Time", 272],
        ],
      },
    ],
  },
  {
    name: "Kendrick Lamar",
    albums: [
      {
        name: "DAMN.",
        year: 2017,
        songs: [
          ["DNA.", 186],
          ["YAH.", 160],
          ["ELEMENT.", 209],
          ["FEEL.", 215],
          ["LOYALTY.", 227, "Rihanna"],
          ["PRIDE.", 275],
          ["HUMBLE.", 177],
          ["LOVE.", 213, "Zacari"],
          ["DUCKWORTH.", 249],
        ],
      },
      {
        name: "GNX",
        year: 2024,
        songs: [
          ["wacced out murals", 317],
          ["squabble up", 158],
          ["luther", 178, "SZA"],
          ["man at the garden", 233],
          ["hey now", 217, "Dody6"],
          ["reincarnated", 276],
          ["tv off", 221, "Lefty Gunplay"],
          ["heart, pt. 6", 292],
          ["gloria", 288, "SZA"],
        ],
      },
    ],
  },
  {
    name: "Daft Punk",
    albums: [
      {
        name: "Discovery",
        year: 2001,
        songs: [
          ["One More Time", 321],
          ["Aerodynamic", 208],
          ["Digital Love", 298],
          ["Harder, Better, Faster, Stronger", 225],
          ["Crescendolls", 212],
          ["Superheroes", 238],
          ["Something About Us", 231],
          ["Voyager", 228],
          ["Veridis Quo", 345],
        ],
      },
      {
        name: "Random Access Memories",
        year: 2013,
        songs: [
          ["Give Life Back to Music", 275],
          ["The Game of Love", 322],
          ["Giorgio by Moroder", 545],
          ["Instant Crush", 338],
          ["Lose Yourself to Dance", 354],
          ["Touch", 499],
          ["Get Lucky", 370, "Pharrell Williams", "Nile Rodgers"],
          ["Fragments of Time", 280],
          ["Contact", 384],
        ],
      },
    ],
  },
  {
    name: "Billie Eilish",
    albums: [
      {
        name: "When We All Fall Asleep, Where Do We Go?",
        year: 2019,
        songs: [
          ["bad guy", 194],
          ["xanny", 244],
          ["you should see me in a crown", 181],
          ["all the good girls go to hell", 169],
          ["wish you were gay", 222],
          ["when the party’s over", 196],
          ["bury a friend", 193],
          ["ilomilo", 156],
          ["i love you", 292],
        ],
      },
      {
        name: "Hit Me Hard and Soft",
        year: 2024,
        songs: [
          ["SKINNY", 219],
          ["LUNCH", 179],
          ["CHIHIRO", 303],
          ["BIRDS OF A FEATHER", 210],
          ["WILDFLOWER", 261],
          ["THE GREATEST", 293],
          ["THE DINER", 186],
          ["BITTERSUITE", 298],
          ["BLUE", 343],
        ],
      },
    ],
  },
  {
    name: "Beyoncé",
    albums: [
      {
        name: "Lemonade",
        year: 2016,
        songs: [
          ["Pray You Catch Me", 196],
          ["Hold Up", 221],
          ["Don’t Hurt Yourself", 234, "Jack White"],
          ["Sorry", 233],
          ["6 Inch", 260, "The Weeknd"],
          ["Daddy Lessons", 288],
          ["Love Drought", 237],
          ["Freedom", 290, "Kendrick Lamar"],
          ["Formation", 206],
        ],
      },
      {
        name: "Renaissance",
        year: 2022,
        songs: [
          ["COZY", 210],
          ["ALIEN SUPERSTAR", 215],
          ["CUFF IT", 225],
          ["ENERGY", 117],
          ["BREAK MY SOUL", 278],
          ["CHURCH GIRL", 224],
          ["PLASTIC OFF THE SOFA", 254],
          ["VIRGO’S GROOVE", 369],
          ["SUMMER RENAISSANCE", 274],
        ],
      },
    ],
  },
];
