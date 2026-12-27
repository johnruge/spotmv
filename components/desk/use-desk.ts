import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyProjection,
  readLibrary,
  undo as undoBackup,
  type Backup,
  type Library,
  type Outcome,
  type ReadList,
} from "@/lib/music/apply";
import type { MusicError, MusicService } from "@/lib/music/service";
import { project, type Change, type Projection, type StagedChange } from "@/lib/music/staging";
import { songs } from "./words";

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
  | { readonly status: "outdated"; readonly names: readonly string[] };

export interface Notice {
  readonly id: number;
  readonly text: string;
}

export type LibraryState =
  | { readonly status: "loading" }
  | { readonly status: "failed" }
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
      () => current && setLibrary({ status: "failed" }),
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
          setLibrary({ status: "failed" });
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
    async (listIds: readonly string[]) => {
      await refresh(null);
      setRun({ status: "outdated", names: listIds.map(nameOf) });
    },
    [nameOf, refresh],
  );

  const save = useCallback(async () => {
    if (library.status !== "ready") return;
    setRun({ status: "working", undoing: false, done: 0, total: 0 });
    const outcome = await applyProjection(service, library.lists, projection, onProgress);
    switch (outcome.status) {
      case "outdated":
        return reportOutdated(outcome.listIds);
      case "stopped":
        if (outcome.backup) await refresh(outcome.backup.after);
        return setRun({ ...outcome, undoing: false });
      case "done": {
        const moved = projection.steps.reduce((sum, step) => sum + step.songs, 0);
        await refresh(outcome.backup.after);
        setChanges([]);
        setHistory((now) => [...now, outcome.backup]);
        setRun(IDLE);
        say(moved > 0 ? `Saved. ${songs(moved)} in place.` : "Saved.");
      }
    }
  }, [library, projection, service, onProgress, refresh, reportOutdated, say]);

  const putBack = useCallback(
    async (backup: Backup): Promise<Outcome> => {
      setRun({ status: "working", undoing: true, done: 0, total: 0 });
      const outcome = await undoBackup(service, backup, onProgress);
      if (outcome.status === "outdated") {
        await reportOutdated(outcome.listIds);
      } else {
        if (outcome.backup) await refresh(outcome.backup.after);
        setRun(outcome.status === "stopped" ? { ...outcome, undoing: true } : IDLE);
      }
      if (outcome.status === "done") {
        // The lists are as the previous save left them, but with new snapshots.
        const read = new Map(outcome.backup.after?.map((list) => [list.id, list]));
        setHistory((now) =>
          now.map((older) => ({
            ...older,
            after: older.after?.map((list) => read.get(list.id) ?? list) ?? null,
          })),
        );
      }
      return outcome;
    },
    [service, onProgress, refresh, reportOutdated],
  );

  /** Undoes the last save. */
  const undo = useCallback(async () => {
    const last = history.at(-1);
    if (!last) return;
    setNotice(null);
    setHistory((now) => now.slice(0, -1));
    const outcome = await putBack(last);
    if (outcome.status === "done") say("Undone. Every song is back where it was.");
  }, [history, putBack, say]);

  /** After a save or an undo stopped halfway: puts everything back. */
  const recover = useCallback(async () => {
    if (run.status !== "stopped" || !run.backup) return;
    const outcome = await putBack(run.backup);
    if (outcome.status === "done") {
      say(
        changes.length > 0
          ? "Every song is back where it was. Your changes are still waiting."
          : "Every song is back where it was.",
      );
    }
  }, [run, putBack, changes, say]);

  /** Closes a problem. A half-made save stays as it is, and can still be undone. */
  const dismissProblem = useCallback(() => {
    if (run.status === "stopped" && run.backup) {
      const { backup } = run;
      setHistory((now) => [...now, backup]);
      if (!run.undoing) setChanges([]);
      say("Left as it is. You can still undo it.");
    }
    setRun(IDLE);
  }, [run, say]);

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
    dismissProblem,
    say,
    hush: useCallback(() => setNotice(null), []),
  };
}

export type DeskState = ReturnType<typeof useDesk>;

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
