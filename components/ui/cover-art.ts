import { LIKED_SONGS, type PlaylistItem } from "@/lib/music/service";

/** Invented artwork, drawn from a name so the same album always looks the same. */
export interface Art {
  readonly background: string;
  readonly shape: string;
  readonly accent: string;
  /** Which of the drawings in Cover to use. */
  readonly pattern: number;
  /** 0 to 1, for turning and placing the drawing. */
  readonly turn: number;
}

export const PATTERN_COUNT = 6;

// Background, shape, accent.
const PALETTES = [
  ["#17453b", "#f2c14e", "#f78154"],
  ["#2b2d6e", "#ff8fa3", "#ffe0b5"],
  ["#7a1f3d", "#f4a261", "#fbe3c0"],
  ["#0d5c75", "#a8e6cf", "#ffd97d"],
  ["#4a2574", "#5bc0eb", "#f9c80e"],
  ["#8c3b1b", "#f6d8ae", "#2e4057"],
  ["#1f6f50", "#d9f2b4", "#ff6f59"],
  ["#24344d", "#7bdff2", "#f7b2bd"],
  ["#a63d57", "#ffd6a5", "#3d1e4f"],
  ["#3b5d1f", "#f0e68c", "#e76f51"],
  ["#13315c", "#f28482", "#f7ede2"],
  ["#6b4226", "#84dcc6", "#ffe8d1"],
] as const;

export function artFor(name: string): Art {
  const seed = hash(name);
  const [background, shape, accent] = PALETTES[seed % PALETTES.length]!;
  return {
    background,
    shape,
    accent,
    pattern: (seed >>> 8) % PATTERN_COUNT,
    turn: ((seed >>> 16) % 360) / 360,
  };
}

/** The colour that stands for a playlist, taken from its first cover. */
export function tintOf(listId: string, items: readonly PlaylistItem[] = []): string {
  if (listId === LIKED_SONGS) return "#0f7a45";
  const album = items.find(({ track }) => track.album)?.track.album;
  return album ? artFor(album).background : "#2a3530";
}

/** FNV-1a. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (const char of text) {
    value = Math.imul(value ^ char.codePointAt(0)!, 0x01000193);
  }
  // Mix the high bits down, since the low ones pick the palette.
  return (value ^ (value >>> 13)) >>> 0;
}
