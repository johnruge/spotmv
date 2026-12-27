import { planCollectArtist, planCopy, planMove } from "./move";
import type { Plan, TrackList, Write } from "./plan";
import { LIKED_SONGS, type PlaylistItem, type Track } from "./service";
import { canSort, planRemoveDuplicates, planSort, type SortKey } from "./tidy";

/** Every list the app has read, by id. */
export type Lists = ReadonlyMap<string, TrackList>;

/** Something the user asked for that hasn't been sent yet. */
export type Change =
  | {
      readonly kind: "move" | "copy";
      readonly from: string;
      readonly to: string;
      readonly uris: readonly string[];
    }
  /** Every song by an artist, from every list. */
  | {
      readonly kind: "collect";
      readonly artist: string;
      readonly to: string;
      /** Leave the songs where they are as well. */
      readonly copy: boolean;
    }
  | {
      readonly kind: "sort";
      readonly listId: string;
      readonly key: SortKey;
      readonly descending: boolean;
    }
  | { readonly kind: "dedupe"; readonly listId: string };

export type StagedChange = Change & {
  readonly id: number;
  /** When it was asked for. ISO 8601. */
  readonly at: string;
};

export interface Step {
  readonly change: StagedChange;
  readonly plan: Plan;
  /** How many different songs it moves or copies. 0 for sorting and tidying. */
  readonly songs: number;
  /** How many of those the destination has already, so they aren't added again. */
  readonly alreadyThere: number;
}

export interface Projection {
  /** Every list as it will be once the steps have run. */
  readonly lists: Lists;
  readonly steps: readonly Step[];
}

/**
 * Works out what a series of changes will do without making any of them. Each
 * change is planned against the result of the ones before it, so taking one out
 * of the middle and projecting again gives the right answer for the rest. A
 * change that no longer fits, because a list changed or is gone, writes nothing.
 */
export function project(base: Lists, changes: readonly StagedChange[]): Projection {
  const lists = new Map(base);
  const tracks = new Map<string, Track>();
  for (const { items } of base.values()) {
    for (const { track } of items) tracks.set(track.uri, track);
  }

  const steps = changes.map((change) => {
    const step = canPlan(change, lists) ? planChange(change, lists) : nothing(change);
    for (const write of step.plan.writes) {
      const list = find(lists, write.listId);
      lists.set(list.id, { id: list.id, items: preview(list, write, tracks, change.at) });
    }
    return step;
  });
  return { lists, steps };
}

/** The lists a change names, whether or not it writes to them. */
export function listsIn(change: Change): string[] {
  switch (change.kind) {
    case "move":
    case "copy":
      return [change.from, change.to];
    case "collect":
      return [change.to];
    case "sort":
    case "dedupe":
      return [change.listId];
  }
}

/** The lists that a projection changes, with how many items they hold before and after. */
export function changedLists(base: Lists, projected: Lists): Plan["counts"] {
  return [...base.values()].flatMap((list) => {
    const after = find(projected, list.id).items;
    return sameTracks(list.items, after)
      ? []
      : [{ listId: list.id, before: list.items.length, after: after.length }];
  });
}

export function sameTracks(a: readonly PlaylistItem[], b: readonly PlaylistItem[]): boolean {
  return a.length === b.length && a.every((item, i) => item.track.uri === b[i]!.track.uri);
}

function canPlan(change: Change, lists: Lists): boolean {
  if (!listsIn(change).every((id) => lists.has(id))) return false;
  return change.kind !== "sort" || canSort(find(lists, change.listId));
}

function nothing(change: StagedChange): Step {
  return { change, plan: { counts: [], writes: [] }, songs: 0, alreadyThere: 0 };
}

function planChange(change: StagedChange, lists: Lists): Step {
  switch (change.kind) {
    case "move":
    case "copy": {
      const wanted = new Set(change.uris);
      const plan = (change.kind === "move" ? planMove : planCopy)(
        find(lists, change.from),
        find(lists, change.to),
        (track) => wanted.has(track.uri),
      );
      return { change, plan, alreadyThere: plan.alreadyThere, songs: countSongs(plan) };
    }
    case "collect": {
      const to = find(lists, change.to);
      const plan = planCollectArtist([...lists.values()], to, change.artist, change.copy);
      return { change, plan, alreadyThere: plan.alreadyThere, songs: countSongs(plan) };
    }
    case "sort": {
      const plan = planSort(find(lists, change.listId), change.key, change.descending);
      return { change, plan, alreadyThere: 0, songs: 0 };
    }
    case "dedupe": {
      const plan = planRemoveDuplicates(find(lists, change.listId));
      return { change, plan, alreadyThere: 0, songs: 0 };
    }
  }
}

function countSongs(plan: ReturnType<typeof planMove>): number {
  return plan.writes
    .filter(({ kind }) => kind === "add")
    .reduce((sum, { uris }) => sum + uris.length, plan.alreadyThere);
}

/** What a list will hold after one write. A test holds this to what the fake does. */
function preview(
  { id, items }: TrackList,
  write: Write,
  tracks: ReadonlyMap<string, Track>,
  addedAt: string,
): PlaylistItem[] {
  const create = (uri: string): PlaylistItem => ({ track: tracks.get(uri)!, addedAt });
  switch (write.kind) {
    case "remove": {
      const removed = new Set(write.uris);
      return items.filter(({ track }) => !removed.has(track.uri));
    }
    case "add": {
      const added = write.uris.map(create);
      if (id === LIKED_SONGS) return [...added, ...items];
      return items.toSpliced(write.position ?? items.length, 0, ...added);
    }
    case "replace": {
      const existing = new Map(items.map((item) => [item.track.uri, item]));
      return write.uris.map((uri) => existing.get(uri) ?? create(uri));
    }
  }
}

function find(lists: Lists, id: string): TrackList {
  const list = lists.get(id);
  if (!list) throw new Error(`No list with id ${id}`);
  return list;
}
