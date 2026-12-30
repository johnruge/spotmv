"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Brand } from "@/components/ui/brand";
import buttons from "@/components/ui/button.module.css";
import { Icon } from "@/components/ui/icons";
import type { HistoryStore } from "@/lib/music/history";
import type { MusicError, MusicService } from "@/lib/music/service";
import styles from "./desk.module.css";
import { DragProvider, useDrag, type Drag, type Payload, type Target } from "./drag";
import { Compare } from "./compare";
import { closeIn, fit, openAt, openIn, resize, SMALL_VIEWS, type Slots } from "./layouts";
import { History } from "./history";
import { LibraryPanel, type LibraryState } from "./library";
import { Pane } from "./pane";
import { Review } from "./review";
import { Search } from "./search";
import { Send, type Parcel } from "./send";
import { Stats } from "./stats";
import { Toolbar, type Density, type Grouping } from "./toolbar";
import { Tray } from "./tray";
import { useFocusHome } from "./use-focus-home";
import { useLinger, useSmall } from "./use-small";
import { useDesk, type DeskState, type Notice, type Permission } from "./use-desk";
import { changesCount, describe, reason, songs } from "./words";

const HELP_ID = "song-list-help";
const NOT_YOURS = "You can only add to your own playlists";

/** How far someone has come: nothing changed yet, changes waiting, saved, or saved and undone. */
export type Progress = "start" | "waiting" | "saved" | "done";

interface Props {
  readonly service: MusicService;
  /** Where saves are kept, to go back to. */
  readonly history: HistoryStore;
  /** Whether changes are allowed yet, and how to ask. Left out where they always are. */
  readonly permission?: Permission;
  /** The playlists to start with. Null leaves a place empty. Without it, the first two open. */
  readonly initialOpen?: Slots;
  /** An artist worth searching for, to show how it works. */
  readonly suggestion?: string;
  /** Told each time that changes. */
  readonly onProgress?: (progress: Progress) => void;
  /** Told which playlists are open, each time that changes. */
  readonly onOpen?: (slots: Slots) => void;
  /** Extra controls for the end of the top bar. */
  readonly children?: ReactNode;
}

/** The whole editing screen. It works with any MusicService. */
export function Desk({ service, history, permission, initialOpen, suggestion, onProgress, onOpen, children }: Props) {
  const [chosen, setSlots] = useState<Slots | null>(initialOpen ? fit(initialOpen) : null);
  const desk = useDesk(service, history, permission ?? null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const { library, projection, stage, say } = desk;
  const small = useSmall();
  const slots = useMemo(() => {
    const first = library.status === "ready" ? library.playlists.filter(({ owned }) => owned).slice(0, 2) : [];
    const all = chosen ?? fit(first.map(({ id }) => id));
    return small ? resize(all, SMALL_VIEWS) : all;
  }, [chosen, library, small]);

  const progress: Progress =
    desk.changes.length > 0 ? "waiting" : desk.canUndo ? "saved" : desk.saves.length > 0 ? "done" : "start";
  useEffect(() => onProgress?.(progress), [onProgress, progress]);

  useEffect(() => {
    if (chosen) onOpen?.(chosen);
  }, [onOpen, chosen]);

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
    return library.status === "loading" ? <Skeleton panes={slots.length} /> : <LoadFailed error={library.error} />;
  }
  return (
    <DragProvider check={check} drop={drop} refuse={refuse}>
      <Surface
        desk={desk}
        library={library}
        small={small}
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
  small,
  slots,
  setSlots,
  selection,
  setSelection,
  suggestion,
  children,
}: {
  desk: DeskState;
  library: Extract<DeskState["library"], { status: "ready" }>;
  small: boolean;
  slots: Slots;
  setSlots(slots: Slots): void;
  selection: Selection | null;
  setSelection(selection: Selection | null): void;
  suggestion: string | null;
  children: ReactNode;
}) {
  const drag = useDrag();
  const [grouping, setGrouping] = useState<Grouping>("artists");
  const [density, setDensity] = useState<Density>("comfortable");
  const [narrow, setNarrow] = useState(false);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [look, setLook] = useState<{ kind: "compare" | "stats"; id: string } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [lookingBack, setLookingBack] = useState(false);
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
    setSearching(true);
    search.current?.focus();
  };
  useShortcuts({ search: focusSearch, takeBack });
  // The tip has done its job once something has been staged.
  if (changes.length > 0 && !hasStaged) setHasStaged(true);
  // What's being dragged needs somewhere to go, so the results step aside.
  if (searching && drag?.underway) setSearching(false);
  const carried = drag?.underway && drag.payload.kind !== "playlist" ? drag : null;
  // Long enough to see the songs land.
  const dropping = useLinger(small && carried !== null, 900);
  useFocusHome();
  useShowOpened(slots);
  // The backup is only in memory, so leaving now could cost songs.
  useStayWhile(run.status === "working" || ("backup" in run && run.backup !== null));
  const last = steps.at(-1);
  const lookedAt = playlists.find(({ id }) => id === look?.id);
  const lookedIn = lists.get(look?.id ?? "");

  const shelf: LibraryState = {
    playlists,
    saved,
    lists,
    open,
    drag,
    onToggle: (id) => {
      setSlots(open.has(id) ? closeIn(slots, id) : openIn(slots, id, small ? SMALL_VIEWS : undefined));
      setSearching(false);
    },
  };

  return (
    <main
      className={styles.desk}
      data-density={small ? "compact" : density}
      data-narrow={narrow || undefined}
      data-dropping={dropping || undefined}
    >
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
      <header className={styles.top}>
        <div className={styles.lead}>
          <Link href="/" className={styles.brand}>
            <Brand />
          </Link>
          <Search
            library={shelf}
            query={query}
            open={searching}
            inputRef={search}
            onQuery={setQuery}
            onOpen={setSearching}
            onSendArtist={({ name, tracks }) =>
              setParcel({ kind: "artist", artist: name, count: tracks.length, copy: false })
            }
            onSendSong={(track, from) =>
              setParcel({ kind: "tracks", from, uris: [track.uri], copy: true, copyOnly: true })
            }
          />
        </div>
        <div className={styles.view}>
          <Toolbar
            grouping={grouping}
            count={slots.length}
            density={density}
            onGrouping={(next) => {
              setGrouping(next);
              // Artists can't be selected, so a selection would be out of sight.
              setSelection(null);
            }}
            onCount={(count) => setSlots(resize(slots, count))}
            onDensity={setDensity}
          />
        </div>
        <div className={styles.extra}>
          <button
            type="button"
            className={styles.history}
            aria-label="History"
            title="History"
            onClick={() => setLookingBack(true)}
          >
            <Icon name="history" />
          </button>
          {children}
        </div>
      </header>

      <div className={styles.library}>
        <LibraryPanel library={shelf} narrow={narrow} spread={dropping} onNarrow={() => setNarrow(!narrow)} />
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
              grouping={grouping}
              playlist={playlist}
              list={lists.get(from)}
              saved={saved.get(from)}
              drag={isTarget ? drag : null}
              selected={selection?.listId === from ? selection.uris : null}
              helpId={HELP_ID}
              onSelect={(uris) => setSelection(uris.length > 0 ? { listId: from, uris: new Set(uris) } : null)}
              onSend={(uris, copy) => setParcel({ kind: "tracks", from, uris, copy })}
              onChange={stage}
              onShowSongs={() => setGrouping("songs")}
              onLook={(kind) => setLook({ kind, id: from })}
              onClose={() => setSlots(closeIn(slots, from))}
            />
          );
        })}
      </div>

      <div className={styles.tray} role="group" aria-label="Changes" tabIndex={-1} data-focus-home>
        {small && carried && <Destination drag={carried} nameOf={desk.nameOf} />}
        <Tray
          steps={steps}
          lists={lists}
          nameOf={desk.nameOf}
          canUndoSave={desk.canUndo}
          small={small}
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
            setSearching(false);
            if (stage(change)) setSelection(null);
          }}
        />
      )}
      {look?.kind === "compare" && lookedAt && (
        <Compare
          playlist={lookedAt}
          playlists={playlists}
          lists={lists}
          onCopy={(change) => {
            setLook(null);
            stage(change);
          }}
          onClose={() => setLook(null)}
        />
      )}
      {look?.kind === "stats" && lookedAt && lookedIn && (
        <Stats name={lookedAt.name} list={lookedIn} onClose={() => setLook(null)} />
      )}
      {lookingBack && run.status === "idle" && (
        <History
          saves={desk.saves}
          lists={saved}
          waiting={changes.length > 0}
          stale={desk.stale}
          onGoBack={(save) => {
            setLookingBack(false);
            void desk.goBack(save);
          }}
          onClose={() => setLookingBack(false)}
        />
      )}
      {(run.status !== "idle" || (reviewing && steps.length > 0)) && (
        <Review desk={desk} saved={saved} onClose={() => setReviewing(false)} />
      )}
    </main>
  );
}

/** Where the songs in the air would go. On a phone, a finger covers the playlist itself. */
function Destination({ drag, nameOf }: { drag: Drag; nameOf: (id: string) => string }) {
  const { payload, target, refusal, copy } = drag;
  if (payload.kind === "playlist") return null;
  const home = payload.kind === "tracks" && !payload.copyOnly ? payload.from : null;
  const to = target?.kind === "list" && target.id !== home ? target.id : null;
  return (
    <p className={styles.destination} data-over={to === null ? undefined : refusal === null ? "ready" : "refused"}>
      {to === null
        ? "Drop it on any playlist"
        : (refusal ?? `${copy ? "Copy" : "Move"} ${songs(payload.tracks.length)} to ${nameOf(to)}`)}
    </p>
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
    <main className={styles.desk} aria-busy="true">
      <h1 className="visually-hidden">Loading your playlists</h1>
      <header className={styles.top}>
        <div className={styles.lead}>
          <span className={styles.brand}>
            <Brand />
          </span>
        </div>
      </header>
      <div className={`${styles.library} ${styles.bone}`} />
      <div className={styles.panes} data-views={panes}>
        {Array.from({ length: panes }, (_, i) => (
          <div key={i} className={styles.bone} />
        ))}
      </div>
      <div className={styles.tray}>
        <p className={styles.loading}>Reading your playlists</p>
      </div>
    </main>
  );
}

function LoadFailed({ error }: { error: MusicError }) {
  return (
    <main className={styles.failed} role="alert">
      <h1>Your playlists couldn’t be loaded</h1>
      <p>{reason(error)}</p>
      {error.code === "signed_out" && (
        <a href="/connect" className={buttons.primary}>
          Connect Spotify
        </a>
      )}
    </main>
  );
}

/** "/" or Command-K searches. Command-Z takes back the last change that isn't saved. */
function useShortcuts(actions: { search(): void; takeBack(): void }): void {
  const latest = useRef(actions);
  // Ready as soon as the desk can be seen, so a quick key press isn't lost.
  useLayoutEffect(() => {
    latest.current = actions;
  });
  useLayoutEffect(() => {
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
