import {
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { Cover } from "@/components/ui/cover";
import { Icon } from "@/components/ui/icons";
import { canMove } from "@/lib/music/move";
import type { PlaylistItem, Track } from "@/lib/music/service";
import { LANDING_MS, LANDING_STAGGER_MS, useBeginDrag } from "./drag";
import styles from "./track-list.module.css";
import { formatTime } from "./words";

interface Props {
  readonly listId: string;
  readonly name: string;
  readonly items: readonly PlaylistItem[];
  /** What the songs shown are filtered by. */
  readonly filter: string;
  /** Songs that aren't in the saved playlist yet. */
  readonly arriving: ReadonlySet<string>;
  readonly selected: ReadonlySet<string>;
  onSelect(uris: readonly string[]): void;
  /** Adds one song to the selection, or takes it out. */
  onToggle(uri: string): void;
  /** The id of the text that explains the keys. */
  readonly helpId: string;
  /** Opens the list of places to send songs to. */
  onSend(uris: readonly string[], copy: boolean): void;
}

interface Row {
  readonly key: string;
  readonly track: Track;
}

/**
 * The songs in one playlist. Select like in a file manager: click, Shift-click,
 * Command-click, or the arrow keys. Every copy of a song is selected together,
 * because they can only move together.
 */
export function TrackList({ listId, name, items, filter, arriving, selected, helpId, onSelect, onToggle, onSend }: Props) {
  const beginDrag = useBeginDrag();
  const listRef = useRef<HTMLUListElement>(null);
  const idBase = useId();
  const rows = useMemo(() => toRows(items), [items]);
  // Kept by key, since filtering and sorting change which row has which number.
  const [cursor, setCursor] = useState({ key: "", index: 0 });
  const [anchor, setAnchor] = useState("");
  const indexOf = (key: string, otherwise: number) => {
    const index = rows.findIndex((row) => row.key === key);
    return index < 0 ? otherwise : index;
  };
  // If that song has left, carry on from where it was.
  const at = indexOf(cursor.key, Math.min(cursor.index, rows.length - 1));
  useMovingRows(listRef, rows, filter, arriving);

  // The selection bar appears over the end of the list, maybe on the row just picked.
  const hasSelection = selected.size > 0;
  useLayoutEffect(() => {
    if (!hasSelection) return;
    listRef.current?.querySelector("[data-current]")?.scrollIntoView({ block: "nearest" });
  }, [hasSelection]);

  const urisBetween = (from: number, to: number) =>
    rows
      .slice(Math.min(from, to), Math.max(from, to) + 1)
      .filter(({ track }) => canMove(track))
      .map(({ track }) => track.uri);

  function moveCursor(to: number, extend: boolean) {
    const next = Math.max(0, Math.min(rows.length - 1, to));
    setCursor({ key: rows[next]!.key, index: next });
    if (extend) onSelect(urisBetween(indexOf(anchor, at), next));
    else setAnchor(rows[next]!.key);
    listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
  }

  function toggle(index: number) {
    const { track } = rows[index]!;
    setAnchor(rows[index]!.key);
    if (canMove(track)) onToggle(track.uri);
  }

  function selectArtist(artist: string) {
    const wanted = artist.toLowerCase();
    onSelect(
      rows
        .filter(({ track }) => canMove(track) && track.artists.some((a) => a.toLowerCase() === wanted))
        .map(({ track }) => track.uri),
    );
  }

  function onClick(event: MouseEvent<HTMLUListElement>) {
    const row = (event.target as HTMLElement).closest<HTMLElement>("[data-index]");
    if (!row) return onSelect([]);
    const index = Number(row.dataset.index);
    const { key, track } = rows[index]!;
    const artist = (event.target as HTMLElement).dataset.artist;
    const touch = (event.nativeEvent as globalThis.PointerEvent).pointerType === "touch";
    setCursor({ key, index });
    if (event.shiftKey) return onSelect(urisBetween(indexOf(anchor, index), index));
    setAnchor(key);
    if (event.metaKey || event.ctrlKey || touch) return toggle(index);
    if (artist && canMove(track)) return selectArtist(artist);
    const alone = selected.size === 1 && selected.has(track.uri);
    onSelect(alone || !canMove(track) ? [] : [track.uri]);
  }

  function onKeyDown(event: KeyboardEvent) {
    const command = event.metaKey || event.ctrlKey;
    const actions: Record<string, () => void> = {
      ArrowDown: () => moveCursor(at + 1, event.shiftKey),
      ArrowUp: () => moveCursor(at - 1, event.shiftKey),
      Home: () => moveCursor(0, event.shiftKey),
      End: () => moveCursor(rows.length - 1, event.shiftKey),
      " ": () => toggle(at),
      Escape: () => onSelect([]),
      Enter: () => send(false),
      m: () => send(false),
      c: () => send(true),
    };
    if (command && event.key.toLowerCase() === "a") {
      event.preventDefault();
      return onSelect(urisBetween(0, rows.length - 1));
    }
    const action = actions[event.key];
    if (!action || command || event.altKey || rows.length === 0) return;
    event.preventDefault();
    action();
  }

  /** With nothing selected, sends the song the cursor is on. */
  function send(copy: boolean) {
    const { track } = rows[at]!;
    if (selected.size > 0) onSend([...selected], copy);
    else if (canMove(track)) onSend([track.uri], copy);
  }

  function onPointerDown(event: PointerEvent<HTMLElement>, track: Track) {
    if (!canMove(track)) return;
    beginDrag(event, () => {
      const wanted = selected.has(track.uri) ? selected : new Set([track.uri]);
      const tracks = new Map(
        items.filter((item) => wanted.has(item.track.uri)).map((item) => [item.track.uri, item.track]),
      );
      return { kind: "tracks", from: listId, tracks: [...tracks.values()] };
    });
  }

  // Rows are memoized, so give them one handler that always reads the latest state.
  const press = useRef(onPointerDown);
  useLayoutEffect(() => {
    press.current = onPointerDown;
  });
  const [onRowPointerDown] = useState(
    () => (event: PointerEvent<HTMLElement>, track: Track) => press.current(event, track),
  );

  return (
    <ul
      ref={listRef}
      className={styles.list}
      role="listbox"
      aria-label={`Songs in ${name}`}
      aria-multiselectable="true"
      aria-describedby={helpId}
      aria-activedescendant={rows.length > 0 ? `${idBase}-${at}` : undefined}
      tabIndex={0}
      data-list-rows
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      {rows.map(({ key, track }, index) => (
        <TrackRow
          key={key}
          id={`${idBase}-${index}`}
          index={index}
          track={track}
          selected={selected.has(track.uri)}
          current={index === at}
          arriving={arriving.has(track.uri)}
          onPointerDown={onRowPointerDown}
        />
      ))}
    </ul>
  );
}

const TrackRow = memo(function TrackRow({
  id,
  index,
  track,
  selected,
  current,
  arriving,
  onPointerDown,
}: {
  id: string;
  index: number;
  track: Track;
  selected: boolean;
  current: boolean;
  arriving: boolean;
  onPointerDown(event: PointerEvent<HTMLElement>, track: Track): void;
}) {
  const fixed = whyFixed(track);
  return (
    <li
      id={id}
      className={styles.row}
      role="option"
      aria-selected={selected}
      aria-disabled={fixed !== null}
      data-index={index}
      data-uri={track.uri}
      data-current={current || undefined}
      data-arriving={arriving || undefined}
      onPointerDown={(event) => onPointerDown(event, track)}
    >
      <Cover album={track.album || track.name} className={styles.cover} />
      <span className={styles.text}>
        <span className={styles.title}>{track.name}</span>
        <span className={styles.detail}>
          {track.artists.map((artist, i) => (
            <span key={artist}>
              {i > 0 && ", "}
              <span className={styles.artist} data-artist={artist} title={`Select every song by ${artist}`}>
                {artist}
              </span>
            </span>
          ))}
          {fixed && (
            <span className={styles.fixed}>
              {track.artists.length > 0 && " · "}
              {fixed}
            </span>
          )}
        </span>
      </span>
      <span className={styles.album}>{track.album}</span>
      {arriving && <span className={styles.new}>New</span>}
      {fixed ? <Icon name="lock" size={15} className={styles.lock} /> : null}
      <span className={styles.time}>{formatTime(track.durationMs)}</span>
    </li>
  );
});

/** Why a track stays where it is, or null if it can move. */
function whyFixed(track: Track): string | null {
  if (track.kind === "episode") return "Podcast episode";
  if (track.kind === "local") return "Local file";
  return track.playable ? null : "Unavailable";
}

/** The same song can be in a playlist twice, so its URI alone isn't a unique key. */
function toRows(items: readonly PlaylistItem[]): Row[] {
  const seen = new Map<string, number>();
  return items.map(({ track }) => {
    const copy = seen.get(track.uri) ?? 0;
    seen.set(track.uri, copy + 1);
    return { key: `${track.uri} ${copy}`, track };
  });
}

/**
 * When songs come, go or change order, slides each row from its old place to
 * its new one. Songs that just arrived wait for the dragged ones to land.
 */
function useMovingRows(
  listRef: { current: HTMLUListElement | null },
  rows: readonly Row[],
  filter: string,
  arriving: ReadonlySet<string>,
): void {
  const last = useRef<{ filter: string; rows: readonly Row[] } | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    const scroller = list?.closest<HTMLElement>("[data-scroller]");
    const before = last.current;
    last.current = { filter, rows };
    // Typing in the filter should feel instant, so only real changes move.
    if (!list || !scroller || !before || before.rows === rows || before.filter !== filter) return;
    if (rows.length === 0) return;

    const old = new Map(before.rows.map(({ key }, i) => [key, i]));
    const height = (list.children[0] as HTMLElement).offsetHeight;
    const oldScroll = scroller.scrollTop;
    const firstAdded = rows.findIndex(({ key }) => !old.has(key));
    if (firstAdded >= 0) {
      const top = list.offsetTop + firstAdded * height;
      const isShown = top >= oldScroll && top + height <= oldScroll + scroller.clientHeight;
      if (!isShown) scroller.scrollTop = top - scroller.clientHeight / 3;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const shift = scroller.scrollTop - oldScroll;
    const start = Math.max(0, Math.floor((scroller.scrollTop - list.offsetTop) / height) - 1);
    const end = Math.min(rows.length, start + Math.ceil(scroller.clientHeight / height) + 3);
    let landed = 0;
    for (let i = start; i < end; i++) {
      const { key, track } = rows[i]!;
      const row = list.children[i] as HTMLElement;
      const was = old.get(key);
      if (was === undefined) {
        const delay = arriving.has(track.uri) ? LANDING_MS + LANDING_STAGGER_MS * landed++ : 0;
        row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay, fill: "backwards" });
        continue;
      }
      const limit = scroller.clientHeight;
      const from = Math.max(-limit, Math.min(limit, (was - i) * height + shift));
      if (from === 0) continue;
      row.animate([{ transform: `translateY(${from}px)` }, { transform: "none" }], {
        duration: 420,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      });
    }
  }, [listRef, rows, filter, arriving]);
}
