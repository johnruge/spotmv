"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { tintOf } from "@/components/ui/cover-art";
import { Icon } from "@/components/ui/icons";
import type { MusicService } from "@/lib/music/service";
import type { Lists } from "@/lib/music/staging";
import styles from "./desk.module.css";
import { DragProvider, useDrag, type Payload, type Target } from "./drag";
import { closeIn, openAt, openIn, resize, type Slots } from "./layouts";
import { LibraryPanel } from "./library";
import { Pane } from "./pane";
import { Review } from "./review";
import { Send, type Parcel } from "./send";
import { Toolbar, type Density } from "./toolbar";
import { Tray } from "./tray";
import { useFocusHome } from "./use-focus-home";
import { useDesk, type DeskState, type Notice } from "./use-desk";
import { changesCount, describe } from "./words";

const HELP_ID = "song-list-help";
const NOT_YOURS = "You can only add to your own playlists";

interface Props {
  readonly service: MusicService;
  /** The playlists to start with. Null leaves a place empty. */
  readonly initialOpen: Slots;
  /** An artist worth searching for, to show how it works. */
  readonly suggestion?: string;
  /** Extra controls for the end of the toolbar. */
  readonly children?: ReactNode;
}

/** The whole editing screen. It works with any MusicService. */
export function Desk({ service, initialOpen, suggestion, children }: Props) {
  const desk = useDesk(service);
  const [slots, setSlots] = useState<Slots>(initialOpen);
  const [selection, setSelection] = useState<Selection | null>(null);
  const { library, projection, stage, say } = desk;

  function check(payload: Payload, target: Target): string | null {
    if (target.kind === "slot" || payload.kind === "playlist") return null;
    const list = projection.lists.get(target.id);
    if (!list) return NOT_YOURS;
    if (payload.kind === "artist") return null;
    const isHere = payload.copyOnly
      ? list.items.some(({ track }) => track.uri === payload.tracks[0]?.uri)
      : payload.from === target.id;
    return isHere ? "Already here" : null;
  }

  function drop(payload: Payload, target: Target, copy: boolean): boolean {
    if (target.kind === "slot") {
      if (payload.kind !== "playlist" || slots[target.index] === payload.id) return false;
      setSlots(openAt(slots, payload.id, target.index));
      return true;
    }
    if (payload.kind === "playlist") return false;
    const to = target.id;
    const staged = stage(
      payload.kind === "artist"
        ? { kind: "collect", artist: payload.artist, to, copy }
        : { kind: copy ? "copy" : "move", from: payload.from, to, uris: payload.tracks.map(({ uri }) => uri) },
    );
    if (staged) setSelection(null);
    return staged;
  }

  function refuse(reason: string) {
    // Songs dropped back where they came from need no explaining.
    if (reason === NOT_YOURS) say(reason);
  }

  if (library.status !== "ready") {
    return library.status === "loading" ? <Skeleton panes={slots.length} /> : <LoadFailed />;
  }
  return (
    <DragProvider check={check} drop={drop} refuse={refuse}>
      <Surface
        desk={desk}
        library={library}
        slots={slots}
        setSlots={setSlots}
        selection={selection}
        setSelection={setSelection}
        suggestion={suggestion ?? null}
      >
        {children}
      </Surface>
    </DragProvider>
  );
}

/** Songs can be selected in one playlist at a time. */
interface Selection {
  readonly listId: string;
  readonly uris: ReadonlySet<string>;
}

function Surface({
  desk,
  library: { playlists, lists: saved },
  slots,
  setSlots,
  selection,
  setSelection,
  suggestion,
  children,
}: {
  desk: DeskState;
  library: Extract<DeskState["library"], { status: "ready" }>;
  slots: Slots;
  setSlots(slots: Slots): void;
  selection: Selection | null;
  setSelection(selection: Selection | null): void;
  suggestion: string | null;
  children: ReactNode;
}) {
  const drag = useDrag();
  const [density, setDensity] = useState<Density>("comfortable");
  const [libraryOpen, setLibraryOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [hasStaged, setHasStaged] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const { projection, changes, run, stage, unstage } = desk;
  const { lists, steps } = projection;
  const open = useMemo(() => new Set(slots.filter((id) => id !== null)), [slots]);

  const takeBack = () => {
    const last = changes.at(-1);
    if (last) unstage(last.id);
  };
  const focusSearch = () => {
    setLibraryOpen(true);
    // The library may only just be appearing.
    requestAnimationFrame(() => search.current?.focus());
  };
  useShortcuts({ search: focusSearch, takeBack });
  // The tip has done its job once something has been staged.
  if (changes.length > 0 && !hasStaged) setHasStaged(true);
  useGlow(slots, saved);
  useFocusHome();
  useShowOpened(slots);
  // The backup is only in memory, so leaving now could cost songs.
  useStayWhile(run.status === "working" || ("backup" in run && run.backup !== null));
  const last = steps.at(-1);

  return (
    <main className={styles.desk} data-density={density} data-library={libraryOpen || undefined}>
      <h1 className="visually-hidden">Your playlists</h1>
      <p id={HELP_ID} className="visually-hidden">
        Arrow keys move, Space selects, and Shift with the arrows selects several. M moves the selected
        songs to another playlist, and C copies them.
      </p>
      <p className="visually-hidden" aria-live="polite">
        {last
          ? `${describe(last, desk.nameOf)}. ${changesCount(steps.length)} waiting to be saved.`
          : "No changes are waiting."}
      </p>
      <div className={styles.library}>
        <LibraryPanel
          playlists={playlists}
          saved={saved}
          lists={lists}
          open={open}
          drag={drag}
          query={query}
          searchRef={search}
          onSearch={setQuery}
          onToggle={(id) => setSlots(open.has(id) ? closeIn(slots, id) : openIn(slots, id))}
          onSendArtist={({ name, tracks }) =>
            setParcel({ kind: "artist", artist: name, count: tracks.length, copy: false })
          }
          onSendSong={(track, from) =>
            setParcel({ kind: "tracks", from, uris: [track.uri], copy: true, copyOnly: true })
          }
        />
      </div>

      <div className={styles.toolbar}>
        <Toolbar
          count={slots.length}
          density={density}
          libraryOpen={libraryOpen}
          onCount={(count) => setSlots(resize(slots, count))}
          onDensity={setDensity}
          onLibrary={() => setLibraryOpen(!libraryOpen)}
        >
          {children}
        </Toolbar>
      </div>

      <div className={styles.panes} data-views={slots.length} data-scroller>
        {slots.map((id, slot) => {
          const playlist = playlists.find((p) => p.id === id);
          const isTarget =
            drag?.target &&
            (drag.target.kind === "slot" ? drag.target.index === slot : drag.target.id === id);
          if (!playlist) {
            return <EmptySlot key={`empty ${slot}`} slot={slot} over={!!isTarget} />;
          }
          const from = playlist.id;
          return (
            <Pane
              key={from}
              slot={slot}
              playlist={playlist}
              list={lists.get(from)}
              saved={saved.get(from)}
              drag={isTarget ? drag : null}
              selected={selection?.listId === from ? selection.uris : null}
              helpId={HELP_ID}
              onSelect={(uris) => setSelection(uris.length > 0 ? { listId: from, uris: new Set(uris) } : null)}
              onSend={(uris, copy) => setParcel({ kind: "tracks", from, uris, copy })}
              onChange={stage}
              onClose={() => setSlots(closeIn(slots, from))}
            />
          );
        })}
      </div>

      <div className={styles.tray} role="group" aria-label="Changes" tabIndex={-1} data-focus-home>
        <Tray
          steps={steps}
          nameOf={desk.nameOf}
          canUndoSave={desk.canUndo}
          suggestion={hasStaged ? null : suggestion}
          onSuggestion={() => {
            setQuery(suggestion ?? "");
            focusSearch();
          }}
          onTakeBack={takeBack}
          onDiscard={desk.discard}
          onReview={() => setReviewing(true)}
          onUndoSave={() => void desk.undo()}
        />
      </div>
      <Toast notice={desk.notice} onHide={desk.hush} />

      {parcel && (
        <Send
          parcel={parcel}
          playlists={playlists}
          lists={lists}
          onClose={() => setParcel(null)}
          onSend={(change) => {
            setParcel(null);
            if (stage(change)) setSelection(null);
          }}
        />
      )}
      {(run.status !== "idle" || (reviewing && steps.length > 0)) && (
        <Review desk={desk} saved={saved} onClose={() => setReviewing(false)} />
      )}
    </main>
  );
}

function EmptySlot({ slot, over }: { slot: number; over: boolean }) {
  return (
    <div className={styles.empty} data-slot={slot} data-over={over || undefined}>
      <Icon name="plus" size={24} />
      <p>Pick a playlist from the library, or drag one here</p>
    </div>
  );
}

function Toast({ notice, onHide }: { notice: Notice | null; onHide(): void }) {
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(onHide, 6000);
    return () => clearTimeout(timer);
  }, [notice, onHide]);
  return (
    <div className={styles.toasts} role="status">
      {notice && (
        <p key={notice.id} className={styles.toast}>
          {notice.text}
        </p>
      )}
    </div>
  );
}

/** What the server sends, before the library has been read. */
function Skeleton({ panes }: { panes: number }) {
  return (
    <main className={styles.desk} data-library aria-busy="true">
      <h1 className="visually-hidden">Loading your playlists</h1>
      <div className={`${styles.library} ${styles.bone}`} />
      <div className={styles.toolbar} />
      <div className={styles.panes} data-views={panes}>
        {Array.from({ length: panes }, (_, i) => (
          <div key={i} className={styles.bone} />
        ))}
      </div>
    </main>
  );
}

function LoadFailed() {
  return (
    <main className={styles.failed} role="alert">
      <h1>Your playlists couldn’t be loaded</h1>
      <p>Reload the page to try again.</p>
    </main>
  );
}

/** "/" or Command-K searches. Command-Z takes back the last change that isn't saved. */
function useShortcuts(actions: { search(): void; takeBack(): void }): void {
  const latest = useRef(actions);
  useEffect(() => {
    latest.current = actions;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      const typing = event.target instanceof HTMLInputElement;
      const command = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      const action =
        (command && key === "k") || (!typing && !command && key === "/")
          ? latest.current.search
          : command && !event.shiftKey && key === "z" && !typing
            ? latest.current.takeBack
            : null;
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

/** Scrolls to a playlist that was just opened, if the desk is too narrow to show it. */
function useShowOpened(slots: Slots): void {
  const before = useRef(slots);
  useEffect(() => {
    const opened = slots.findIndex((id) => id !== null && !before.current.includes(id));
    before.current = slots;
    if (opened < 0) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .querySelector(`[data-slot="${opened}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [slots]);
}

/** Asks before closing the page while something is being written. */
function useStayWhile(busy: boolean): void {
  useEffect(() => {
    if (!busy) return;
    const onLeave = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [busy]);
}

/** Lights the background in the colours of the first two open playlists. */
function useGlow(slots: Slots, saved: Lists): void {
  const [a, b] = slots
    .filter((id) => id !== null)
    .map((id) => tintOf(id, saved.get(id)?.items));
  useEffect(() => {
    const { style } = document.documentElement;
    if (a) style.setProperty("--glow-a", a);
    if (b) style.setProperty("--glow-b", b);
    return () => {
      style.removeProperty("--glow-a");
      style.removeProperty("--glow-b");
    };
  }, [a, b]);
}
