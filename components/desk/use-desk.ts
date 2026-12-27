import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyProjection,
  readLibrary,
  rebase,
  returnMissing,
  undo as undoBackup,
  type Backup,
  type Library,
  type ReadList,
} from "@/lib/music/apply";
import { LIKED_SONGS, MusicError, type MusicService } from "@/lib/music/service";
import { project, sameTracks, type Change, type Projection, type StagedChange } from "@/lib/music/staging";
import { changesCount, songs } from "./words";

/** What the app is doing with the user's playlists right now. */
export type Run =
  | { readonly status: "idle" }
  | { readonly status: "working"; readonly undoing: boolean; readonly done: number; readonly total: number }
  | {
      readonly status: "stopped";
      readonly undoing: boolean;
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

const IDLE: Run = { status: "idle" };
const EMPTY: Projection = { lists: new Map(), steps: [] };

/**
 * The user's library, the changes waiting to be saved, and what was saved.
 * Nothing here writes until `save` or `undo` is called.
 */
export function useDesk(service: MusicService) {
  const [library, setLibrary] = useState<LibraryState>({ status: "loading" });
  const [changes, setChanges] = useState<readonly StagedChange[]>([]);
  const [history, setHistory] = useState<readonly Backup[]>([]);
  const [run, setRun] = useState<Run>(IDLE);
  const [notice, setNotice] = useState<Notice | null>(null);
  const nextId = useRef(1);

  useEffect(() => {
    let current = true;
    readLibrary(service).then(
      (loaded) => current && setLibrary({ status: "ready", ...loaded }),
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
  }, [service]);

  const projection = useMemo(
    () => (library.status === "ready" ? project(library.lists, changes) : EMPTY),
    [library, changes],
  );

  const nameOf = useCallback(
    (id: string) =>
      (library.status === "ready" && library.playlists.find((p) => p.id === id)?.name) || "a playlist",
    [library],
  );

  const say = useCallback((text: string) => {
    setNotice({ id: nextId.current++, text });
  }, []);

  /** Adds a change to the ones waiting. False if it wouldn't do anything. */
  const stage = useCallback(
    (change: Change): boolean => {
      if (library.status !== "ready") return false;
      const staged = { ...change, id: nextId.current++, at: new Date().toISOString() };
      const next = [...changes, staged];
      const step = project(library.lists, next).steps.at(-1)!;
      if (step.plan.writes.length === 0) {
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
        } catch {
          // Keep showing what was there. Saving checks it against the service anyway.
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

  /** Sends the waiting changes. Resolves to whether everything was saved. */
  const save = useCallback(async (): Promise<boolean> => {
    if (library.status !== "ready") return false;
    setRun({ status: "working", undoing: false, done: 0, total: 0 });
    const outcome = await applyProjection(service, library.lists, projection, onProgress);
    switch (outcome.status) {
      case "outdated":
        await reportOutdated(outcome.listIds, null);
        return false;
      case "stopped":
        await refresh(outcome.backup?.after ?? null);
        setRun({ ...outcome, undoing: false });
        return false;
      case "done": {
        const made = projection.steps.filter(({ plan }) => plan.writes.length > 0).length;
        await refresh(outcome.backup.after);
        setChanges([]);
        setHistory((now) => [...now, outcome.backup]);
        setRun(IDLE);
        say(`Saved. ${changesCount(made)} made.`);
        return true;
      }
    }
  }, [library, projection, service, onProgress, refresh, reportOutdated, say]);

  /** Restores a backup, and says what the user ends up with. */
  const putBack = useCallback(
    async (backup: Backup, success: string) => {
      setRun({ status: "working", undoing: true, done: 0, total: 0 });
      const outcome = await undoBackup(service, backup, onProgress);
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
    [service, nameOf, onProgress, refresh, reportOutdated, say],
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
    const outcome = await returnMissing(service, backup, onProgress);
    if (outcome.status === "outdated") return reportOutdated(outcome.listIds, backup);
    await refresh(null);
    if (outcome.status === "stopped") return setRun({ ...outcome, undoing: true });
    const count = outcome.backup.writes.reduce((sum, { uris }) => sum + uris.length, 0);
    forget(backup);
    setRun(IDLE);
    say(count > 0 ? `Added back ${songs(count)}.` : "Nothing was missing.");
  }, [run, service, onProgress, refresh, reportOutdated, forget, say]);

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
