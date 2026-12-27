import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyProjection,
  goBack as sendReturn,
  readLibrary,
  rebase,
  returnMissing,
  undo as undoBackup,
  type Backup,
  type BeforeWriting,
  type Library,
  type ReadList,
} from "@/lib/music/apply";
import { planReturn, withSave, type HistoryStore, type Save } from "@/lib/music/history";
import type { Write } from "@/lib/music/plan";
import type { Pending } from "@/lib/music/pending";
import { LIKED_SONGS, MusicError, type MusicService } from "@/lib/music/service";
import { listsIn, project, sameTracks, type Change, type Projection, type StagedChange } from "@/lib/music/staging";
import { changesCount, describe, formatMoment, songs } from "./words";

/** What the app is doing with the user's playlists right now. */
export type Run =
  | { readonly status: "idle" }
  | { readonly status: "working"; readonly undoing: boolean; readonly done: number; readonly total: number }
  | {
      readonly status: "stopped";
      readonly undoing: boolean;
      /** Whether it was going back to an earlier save. */
      readonly returning?: boolean;
      readonly backup: Backup | null;
      readonly error: MusicError;
    }
  | {
      readonly status: "outdated";
      readonly names: readonly string[];
      /** What couldn't be put back, if this was an undo. */
      readonly backup: Backup | null;
    };

export interface Notice {
  readonly id: number;
  readonly text: string;
}

export type LibraryState =
  | { readonly status: "loading" }
  | { readonly status: "failed"; readonly error: MusicError }
  | ({ readonly status: "ready" } & Library);

/** Asking to edit means leaving the page. This is how waiting changes get across. */
export interface Permission {
  readonly granted: boolean;
  /** The id of the request that Spotify just agreed to, if it did. */
  readonly agreedTo: string | null;
  /** Changes that were waiting when the user left to be asked. */
  readonly pending: Pending | null;
  /** Leaves the page. Nothing after this runs. */
  ask(pending: Pending | null): void;
}

const IDLE: Run = { status: "idle" };
const EMPTY: Projection = { lists: new Map(), steps: [] };

/**
 * The user's library, the changes waiting to be saved, and what was saved.
 * Nothing here writes until `save` or `undo` is called.
 */
export function useDesk(service: MusicService, store: HistoryStore, permission: Permission | null) {
  const [library, setLibrary] = useState<LibraryState>({ status: "loading" });
  const [changes, setChanges] = useState<readonly StagedChange[]>([]);
  const [history, setHistory] = useState<readonly Backup[]>([]);
  const [saves, setSaves] = useState<readonly Save[]>([]);
  const [run, setRun] = useState<Run>(IDLE);
  /** Whether what is shown may no longer be what Spotify has. */
  const [stale, setStale] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const nextId = useRef(1);
  /** Whether to carry on with a save that stopped to ask Spotify. */
  const [resuming, setResuming] = useState(false);
  const pending = permission?.pending ?? null;
  const agreedTo = permission?.agreedTo ?? null;

  const say = useCallback((text: string) => {
    setNotice({ id: nextId.current++, text });
  }, []);

  useEffect(() => {
    let current = true;
    readLibrary(service).then(
      (loaded) => {
        if (!current) return;
        setLibrary({ status: "ready", ...loaded });
        if (!pending) return;
        const { changes: waiting, seen } = pending;
        // Another account, or a playlist that's gone.
        if (Object.keys(seen).some((id) => !loaded.lists.has(id))) {
          return say("Those playlists aren’t here any more, so the changes were dropped.");
        }
        nextId.current = Math.max(0, ...waiting.map(({ id }) => id)) + 1;
        setChanges(waiting);
        const isSame = sameWrites(writesIn(project(loaded.lists, waiting)), pending.writes) && Object.entries(seen).every(
          ([id, uris]) => loaded.lists.get(id)!.items.map(({ track }) => track.uri).join() === uris.join(),
        );
        if (agreedTo !== pending.id) say("Nothing was changed. Your changes are still waiting.");
        else if (isSame) setResuming(true);
        else say("A playlist was edited in the meantime. Review your changes again.");
      },
      (error) =>
        current &&
        setLibrary({
          status: "failed",
          error: error instanceof MusicError ? error : new MusicError("unavailable", "Couldn't read the library"),
        }),
    );
    return () => {
      current = false;
    };
  }, [service, pending, agreedTo, say]);

  useEffect(() => {
    let current = true;
    store.list().then(
      (kept) => current && setSaves(kept),
      () => {
        // The library fails to load for the same reasons, and says so.
      },
    );
    return () => {
      current = false;
    };
  }, [store]);

  const projection = useMemo(
    () => (library.status === "ready" ? project(library.lists, changes) : EMPTY),
    [library, changes],
  );

  const nameOf = useCallback(
    (id: string) =>
      (library.status === "ready" && library.playlists.find((p) => p.id === id)?.name) || "a playlist",
    [library],
  );

  /** Adds a change to the ones waiting. False if it wouldn't do anything. */
  const stage = useCallback(
    (change: Change): boolean => {
      if (library.status !== "ready") return false;
      const staged = { ...change, id: nextId.current++, at: new Date().toISOString() };
      const last = changes.at(-1);
      // Turning a sort around takes its place, so the playlist isn't written twice.
      const turned =
        change.kind === "sort" &&
        last?.kind === "sort" &&
        last.listId === change.listId &&
        last.key === change.key &&
        last.descending !== change.descending;
      const earlier = turned ? changes.slice(0, -1) : changes;
      const next = [...earlier, staged];
      const step = project(library.lists, next).steps.at(-1)!;
      if (step.plan.writes.length === 0) {
        if (turned) {
          // Back in the order it started in, so there is nothing left to save.
          setChanges(earlier);
          return true;
        }
        say(nothingToDo(staged, nameOf));
        return false;
      }
      setChanges(next);
      setNotice(null);
      return true;
    },
    [library, changes, nameOf, say],
  );

  const unstage = useCallback((id: number) => {
    setChanges((now) => now.filter((change) => change.id !== id));
  }, []);

  /** Shows what the lists hold now, and lets older backups know about it. */
  const refresh = useCallback(
    async (after: readonly ReadList[] | null) => {
      if (!after) {
        try {
          setLibrary({ status: "ready", ...(await readLibrary(service)) });
          setStale(false);
        } catch {
          // Keep showing what was there. Saving checks it against the service anyway.
          setStale(true);
        }
        return;
      }
      const read = new Map(after.map((list) => [list.id, list]));
      setLibrary((now) =>
        now.status === "ready" ? { ...now, lists: new Map([...now.lists, ...read]) } : now,
      );
    },
    [service],
  );

  const onProgress = useCallback((done: number, total: number) => {
    setRun((now) => (now.status === "working" ? { ...now, done, total } : now));
  }, []);

  const reportOutdated = useCallback(
    async (listIds: readonly string[], backup: Backup | null) => {
      await refresh(null);
      setRun({ status: "outdated", backup, names: listIds.map(nameOf) });
    },
    [nameOf, refresh],
  );

  /**
   * Keeps a save before its first write, so it can be gone back to even if the
   * page closes halfway, and completes it once the lists have been read again.
   */
  const recorder = useCallback(
    (what: readonly string[]) => {
      const id = crypto.randomUUID();
      const at = new Date().toISOString();
      let kept: Save | null = null;
      const uris = (list: ReadList) => list.items.map(({ track }) => track.uri);
      const put = async (save: Save) => {
        await store.put(save);
        kept = save;
        setSaves((now) => withSave(now, save));
      };
      const start: BeforeWriting = (lists) =>
        put({
          id,
          at,
          what: what.map((line) => line.slice(0, 500)),
          lists: lists.map((list) => ({
            id: list.id, name: nameOf(list.id).slice(0, 500), before: uris(list), after: null,
          })),
        });
      const finish = async (after: readonly ReadList[] | null | undefined) => {
        if (!kept || !after) return;
        const lists = kept.lists.map((saved) => {
          const list = after.find(({ id: listId }) => listId === saved.id);
          return list ? { ...saved, after: uris(list) } : saved;
        });
        // What was kept before the first write is already enough to go back.
        await put({ ...kept, lists }).catch(() => {});
      };
      return { start, finish };
    },
    [store, nameOf],
  );

  /** Sends the waiting changes. Resolves to whether everything was saved. */
  const save = useCallback(async (): Promise<boolean> => {
    if (library.status !== "ready") return false;
    if (permission && !permission.granted) {
      const ids = new Set([
        ...projection.steps.flatMap(({ change }) => listsIn(change)),
        ...projection.steps.flatMap(({ plan }) => plan.writes.map(({ listId }) => listId)),
      ]);
      const uris = (id: string) => library.lists.get(id)!.items.map(({ track }) => track.uri);
      permission.ask({
        id: crypto.randomUUID(),
        changes,
        writes: writesIn(projection),
        seen: Object.fromEntries([...ids].map((id) => [id, uris(id)])),
      });
      return false;
    }
    setRun({ status: "working", undoing: false, done: 0, total: 0 });
    const active = projection.steps.filter(({ plan }) => plan.writes.length > 0);
    const record = recorder(active.map((step) => describe(step, nameOf)));
    const outcome = await applyProjection(service, library.lists, projection, onProgress, record.start);
    if (outcome.status !== "outdated") await record.finish(outcome.backup?.after);
    switch (outcome.status) {
      case "outdated":
        await reportOutdated(outcome.listIds, null);
        return false;
      case "stopped":
        await refresh(outcome.backup?.after ?? null);
        setRun({ ...outcome, undoing: false });
        return false;
      case "done": {
        await refresh(outcome.backup.after);
        setChanges([]);
        setHistory((now) => [...now, outcome.backup]);
        setRun(IDLE);
        say(`Saved. ${changesCount(active.length)} made.`);
        return true;
      }
    }
  }, [library, projection, changes, permission, service, nameOf, recorder, onProgress, refresh, reportOutdated, say]);

  // Back from Spotify, which agreed, with everything as it was reviewed.
  useEffect(() => {
    if (!resuming) return;
    const timer = setTimeout(() => {
      setResuming(false);
      void save();
    });
    return () => clearTimeout(timer);
  }, [resuming, save]);

  /** Restores a backup, and says what the user ends up with. */
  const putBack = useCallback(
    async (backup: Backup, success: string) => {
      setRun({ status: "working", undoing: true, done: 0, total: 0 });
      const record = recorder([undoing(backup, saves)]);
      const outcome = await undoBackup(service, backup, onProgress, record.start);
      if (outcome.status !== "outdated") await record.finish(outcome.backup?.after);
      if (outcome.status === "outdated") return reportOutdated(outcome.listIds, backup);

      await refresh(outcome.backup?.after ?? null);
      if (outcome.status === "stopped") return setRun({ ...outcome, undoing: true });

      const { before, after } = outcome.backup;
      const now = after ?? [];
      const gone = backup.before.filter(({ id }) => !before.some((list) => list.id === id));
      setHistory((older) => older.map((entry) => rebase(entry, backup, now)));
      setRun(IDLE);
      say(
        [
          success,
          ...gone.map(({ id }) => `${nameOf(id)} is gone, so it wasn’t restored.`),
          ...(isLikedReordered(backup, now) ? ["Songs returned to Liked Songs are at its top."] : []),
        ].join(" "),
      );
    },
    [service, nameOf, saves, recorder, onProgress, refresh, reportOutdated, say],
  );

  /** Has everything as it was before an earlier save. That's kept as a save too. */
  const goBack = useCallback(
    async (save: Save) => {
      if (library.status !== "ready" || changes.length > 0) return;
      if (permission && !permission.granted) return permission.ask(null);
      const { changed, writes } = planReturn(saves, save.id, library.lists);
      setRun({ status: "working", undoing: true, done: 0, total: 0 });
      const record = recorder([`Went back to before ${formatMoment(save.at)}`]);
      const now = changed.map(({ now: { id } }) => library.lists.get(id)!);
      const outcome = await sendReturn(service, now, writes, onProgress, record.start);
      if (outcome.status === "outdated") return reportOutdated(outcome.listIds, null);
      await record.finish(outcome.backup?.after);
      await refresh(outcome.backup?.after ?? null);
      if (outcome.status === "stopped") return setRun({ ...outcome, undoing: false, returning: true });
      setHistory((older) => [...older, outcome.backup]);
      setRun(IDLE);
      say(`Back to before ${formatMoment(save.at)}.`);
    },
    [library, changes, saves, permission, service, recorder, onProgress, refresh, reportOutdated, say],
  );

  /** Saves that touched the same lists can't be undone once one of them couldn't be. */
  const forget = useCallback((backup: Backup) => {
    const ids = new Set(backup.before.map(({ id }) => id));
    setHistory((now) => now.filter(({ before }) => !before.some(({ id }) => ids.has(id))));
  }, []);

  /** After an undo was refused: adds back the songs that are missing, and removes nothing. */
  const addBack = useCallback(async () => {
    if (run.status !== "outdated" || !run.backup) return;
    const { backup } = run;
    setRun({ status: "working", undoing: true, done: 0, total: 0 });
    const record = recorder(["Added back missing songs"]);
    const outcome = await returnMissing(service, backup, onProgress, record.start);
    if (outcome.status !== "outdated") await record.finish(outcome.backup?.after);
    if (outcome.status === "outdated") return reportOutdated(outcome.listIds, backup);
    await refresh(null);
    if (outcome.status === "stopped") return setRun({ ...outcome, undoing: true });
    const count = outcome.backup.writes.reduce((sum, { uris }) => sum + uris.length, 0);
    forget(backup);
    setRun(IDLE);
    say(count > 0 ? `Added back ${songs(count)}.` : "Nothing was missing.");
  }, [run, service, recorder, onProgress, refresh, reportOutdated, forget, say]);

  /** Undoes the last save. */
  const undo = useCallback(async () => {
    const last = history.at(-1);
    if (!last) return;
    setNotice(null);
    setHistory((now) => now.slice(0, -1));
    await putBack(last, "Undone.");
  }, [history, putBack]);

  /** After a save or an undo stopped halfway: puts everything back. */
  const recover = useCallback(async () => {
    if (run.status !== "stopped" || !run.backup) return;
    const waiting = changes.length > 0 ? " Your changes are still waiting." : "";
    await putBack(run.backup, `Everything is back as it was.${waiting}`);
  }, [run, putBack, changes]);

  /** Closes a problem. A half-made save stays as it is, and can still be undone. */
  const dismissProblem = useCallback(() => {
    if (run.status === "stopped" && run.backup) {
      const { backup } = run;
      setHistory((now) => [...now, backup]);
      if (!run.undoing) setChanges([]);
      say("Left as it is. You can still undo it.");
    }
    if (run.status === "outdated" && run.backup) forget(run.backup);
    setRun(IDLE);
  }, [run, forget, say]);

  return {
    library,
    projection,
    changes,
    run,
    notice,
    canUndo: history.length > 0,
    /** Whether Spotify will ask before the next save. */
    willAsk: permission !== null && !permission.granted,
    saves,
    stale,
    goBack,
    nameOf,
    stage,
    unstage,
    discard: useCallback(() => setChanges([]), []),
    save,
    undo,
    recover,
    addBack,
    dismissProblem,
    say,
    hush: useCallback(() => setNotice(null), []),
  };
}

/** Names the save that a backup came from, so the history says what was undone. */
function undoing(backup: Backup, saves: readonly Save[]): string {
  const uris = ({ items }: ReadList) => items.map(({ track }) => track.uri).join();
  const from = saves.find(({ lists }) =>
    backup.before.every((list) => lists.some(({ id, before }) => id === list.id && before.join() === uris(list))),
  );
  return from?.what[0] ? `Undid: ${from.what[0]}`.slice(0, 500) : "Undid a save";
}

function writesIn({ steps }: Projection): readonly Write[] {
  return steps.flatMap(({ plan }) => plan.writes);
}

function sameWrites(a: readonly Write[], b: readonly Write[]): boolean {
  const list = (writes: readonly Write[]) =>
    JSON.stringify(writes.map(({ kind, listId, uris, position }) => [kind, listId, uris, position ?? null]));
  return list(a) === list(b);
}

export type DeskState = ReturnType<typeof useDesk>;

/** Spotify puts songs added to Liked Songs at the top, so undo can't return them to their old spot. */
function isLikedReordered({ before }: Backup, now: readonly ReadList[]): boolean {
  const [was, is] = [before, now].map((lists) => lists.find(({ id }) => id === LIKED_SONGS));
  return !!was && !!is && !sameTracks(was.items, is.items);
}

function nothingToDo(change: Change, nameOf: (id: string) => string): string {
  switch (change.kind) {
    case "sort":
      return "It's already in that order.";
    case "dedupe":
      return "No duplicates here.";
    case "collect":
      return `${nameOf(change.to)} already has every song by ${change.artist}.`;
    default:
      return `${nameOf(change.to)} already has ${change.uris.length === 1 ? "that song" : "those songs"}.`;
  }
}
