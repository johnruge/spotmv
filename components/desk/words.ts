import type { MusicError } from "@/lib/music/service";
import type { TrackList } from "@/lib/music/plan";
import type { Step } from "@/lib/music/staging";
import type { SortKey } from "@/lib/music/tidy";

export function songs(count: number): string {
  return count === 1 ? "1 song" : `${count} songs`;
}

export function playlists(count: number): string {
  return count === 1 ? "1 playlist" : `${count} playlists`;
}

export function changesCount(count: number): string {
  return count === 1 ? "1 change" : `${count} changes`;
}

export function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return `${hours ? `${hours}:${pad(minutes)}` : minutes}:${pad(seconds % 60)}`;
}

/** "2 hr 14 min", for how long a playlist lasts. */
export function formatLength(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
}

/** What the Sort menu offers. Title and album can also go from Z to A, with the headings over the songs. */
export const SORTS: readonly { key: SortKey; descending: boolean; label: string }[] = [
  { key: "duration", descending: false, label: "Length, shortest first" },
  { key: "duration", descending: true, label: "Length, longest first" },
  { key: "title", descending: false, label: "Title, A to Z" },
  { key: "artist", descending: false, label: "Artist, A to Z" },
  { key: "album", descending: false, label: "Album, A to Z" },
  { key: "released", descending: true, label: "Release date, newest first" },
  { key: "released", descending: false, label: "Release date, oldest first" },
  { key: "added", descending: true, label: "Date added, newest first" },
  { key: "added", descending: false, label: "Date added, oldest first" },
];

const SORTED_BY: Record<SortKey, string> = {
  duration: "length",
  title: "title",
  artist: "artist",
  album: "album",
  released: "release date",
  added: "date added",
};

export function sortLabel(key: SortKey, descending: boolean): string {
  return SORTS.find((sort) => sort.key === key && sort.descending === descending)?.label ?? `${key === "title" ? "Title" : "Album"}, Z to A`;
}

/** What a change does, in a few words. */
export function describe({ change, plan, songs: count }: Step, nameOf: (id: string) => string): string {
  switch (change.kind) {
    case "move":
      return `Move ${songs(count)} from ${nameOf(change.from)} to ${nameOf(change.to)}`;
    case "copy":
      return `Copy ${songs(count)} from ${nameOf(change.from)} to ${nameOf(change.to)}`;
    case "collect":
      return change.copy
        ? `Copy ${songs(count)} by ${change.artist} to ${nameOf(change.to)}`
        : `Gather ${songs(count)} by ${change.artist} from ${playlists(sourceCount(plan))} into ${nameOf(change.to)}`;
    case "sort":
      return `Sort ${nameOf(change.listId)}: ${sortLabel(change.key, change.descending)}`;
    case "dedupe": {
      const extra = plan.counts.reduce((sum, { before, after }) => sum + before - after, 0);
      return `Remove ${extra === 1 ? "1 duplicate" : `${extra} duplicates`} from ${nameOf(change.listId)}`;
    }
  }
}

/** The same in as little room as possible, for the bar at the bottom. */
export function describeBriefly(step: Step, nameOf: (id: string) => string): string {
  const { change, songs: count } = step;
  if (change.kind === "sort") return `Sort ${nameOf(change.listId)} by ${SORTED_BY[change.key]}`;
  if (!("to" in change)) return describe(step, nameOf);
  const copy = change.kind === "copy" || (change.kind === "collect" && change.copy);
  return `${copy ? "Copy" : "Move"} ${songs(count)} to ${nameOf(change.to)}`;
}

function sourceCount({ writes }: Step["plan"]): number {
  return new Set(writes.filter(({ kind }) => kind === "remove").map(({ listId }) => listId)).size;
}

/** A list that keeps its length was either put in another order or had songs swapped. */
export function sameCount(saved: TrackList, list: TrackList): string {
  const before = new Set(saved.items.map(({ track }) => track.uri));
  const added = list.items.filter(({ track }) => !before.has(track.uri)).length;
  return added === 0 ? "New order" : `+${added} −${added}`;
}

/** Why something didn't work, in words that help. */
export function reason({ code, retryAt }: MusicError): string {
  switch (code) {
    case "signed_out":
      return "Your Spotify sign-in has ended. Connect again to carry on.";
    case "quota_exceeded":
      return `Spotify’s limit for this app has been reached. Try again ${retryAt ? `after ${formatMoment(retryAt)}` : "tomorrow"}.`;
    case "forbidden":
      return "Spotify didn’t allow that. The person who made the Spotify app needs Premium, and anyone else has to be added to it.";
    case "no_backup":
      return "The backup couldn’t be saved on this computer.";
    case "not_found":
      return "One of the playlists is gone.";
    default:
      return "The connection dropped.";
  }
}

/** A time today, or a day and a time. */
export function formatMoment(iso: string): string {
  const at = new Date(iso);
  const isToday = at.toDateString() === new Date().toDateString();
  return at.toLocaleString("en", {
    ...(!isToday && { weekday: "short", month: "short", day: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
}
