/** How many playlists fit on a phone, one above the other. */
export const SMALL_VIEWS = 2;

/** How many playlists can be open at once: two to move between, or four to sort into. */
export const VIEW_COUNTS = [2, 4] as const;

/** One entry for each place on the desk: a playlist id, or null if it's empty. */
export type Slots = readonly (string | null)[];

/** Changes how many places there are, keeping open playlists for as long as they fit. */
export function resize(slots: Slots, count: number): Slots {
  const open = slots.filter((id) => id !== null);
  // Without anything to squeeze, everything keeps its place.
  const kept = slots.length <= count ? slots : open.slice(0, count);
  return [...kept, ...Array<null>(count - kept.length).fill(null)];
}

/** Changes the number of places to one that's offered. A tab can remember one that no longer is. */
export function fit(slots: Slots): Slots {
  return resize(slots, VIEW_COUNTS.find((count) => count >= slots.length) ?? VIEW_COUNTS[1]);
}

/** Opens a playlist in a free place, making room if there is none and `most` allows it. */
export function openIn(slots: Slots, id: string, most = Infinity): Slots {
  if (slots.includes(id)) return slots;
  const free = slots.indexOf(null);
  if (free >= 0) return slots.with(free, id);
  const more = VIEW_COUNTS.find((count) => count > slots.length && count <= most);
  return more ? resize(slots, more).with(slots.length, id) : slots.with(-1, id);
}

/** Opens a playlist in one place. If it was open in another, the two swap. */
export function openAt(slots: Slots, id: string, index: number): Slots {
  const was = slots.indexOf(id);
  const moved = was >= 0 ? slots.with(was, slots[index] ?? null) : slots;
  return moved.with(index, id);
}

export function closeIn(slots: Slots, id: string): Slots {
  return slots.map((open) => (open === id ? null : open));
}
