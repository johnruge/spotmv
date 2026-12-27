import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { albumsOf, Mosaic } from "@/components/ui/cover";
import { artFor } from "@/components/ui/cover-art";
import { Icon } from "@/components/ui/icons";
import { SearchField } from "@/components/ui/search-field";
import { canMove } from "@/lib/music/move";
import type { TrackList as List } from "@/lib/music/plan";
import { artistsIn, matcher, matchesTrack, orderArtists, type ArtistOrder } from "@/lib/music/search";
import { LIKED_SONGS, type Playlist } from "@/lib/music/service";
import type { Change } from "@/lib/music/staging";
import { canSort, planRemoveDuplicates, planSort, type SortKey } from "@/lib/music/tidy";
import { ArtistCard, ArtistGrid } from "./artist-card";
import { ArtistList } from "./artist-list";
import { useBeginDrag, type Drag } from "./drag";
import styles from "./pane.module.css";
import { Popover } from "./popover";
import type { Grouping } from "./toolbar";
import { TrackList } from "./track-list";
import { formatLength, songs, SORTS } from "./words";

const NONE: ReadonlySet<string> = new Set();

export interface PaneProps {
  readonly slot: number;
  readonly grouping: Grouping;
  readonly playlist: Playlist;
  /** What it will hold once the waiting changes are saved. Undefined if it can't be opened. */
  readonly list: List | undefined;
  readonly saved: List | undefined;
  /** Only while something is dragged over it. */
  readonly drag: Drag | null;
  readonly selected: ReadonlySet<string> | null;
  readonly helpId: string;
  onSelect(uris: readonly string[]): void;
  onSend(uris: readonly string[], copy: boolean): void;
  onChange(change: Change): void;
  /** Turns every open playlist from artists to songs. */
  onShowSongs(): void;
  /** Opens a closer look at this playlist. */
  onLook(look: "compare" | "stats"): void;
  onClose(): void;
}

/** One open playlist. */
export function Pane(props: PaneProps) {
  const { slot, grouping, playlist, list, saved, drag, selected, helpId, onSelect, onSend, onClose } = props;
  const { id, name } = playlist;
  const beginDrag = useBeginDrag();
  const [filter, setFilter] = useState("");
  const [finding, setFinding] = useState(false);
  const [order, setOrder] = useState<ArtistOrder>("songs");
  const findButton = useRef<HTMLButtonElement>(null);
  const all = useMemo(() => list?.items ?? [], [list]);
  const albums = useMemo(() => albumsOf(all), [all]);
  const matches = useMemo(() => matcher(filter), [filter]);
  const shown = useMemo(
    () => (matches ? all.filter(({ track }) => matchesTrack(matches, track)) : all),
    [all, matches],
  );
  const artists = useMemo(
    () => (grouping === "songs" && matches && list ? artistsIn([list]).filter((a) => matches(a.name)).slice(0, 3) : []),
    [grouping, matches, list],
  );
  const groups = useMemo(() => {
    if (grouping === "songs" || !list) return [];
    const everyone = orderArtists(artistsIn([list]), order);
    if (!matches) return everyone;
    // Everything by an artist who matches, and otherwise only the songs that do.
    return everyone
      .map((artist) =>
        matches(artist.name)
          ? artist
          : { ...artist, tracks: artist.tracks.filter(({ name, album }) => matches(name) || matches(album)) },
      )
      .filter(({ tracks }) => tracks.length > 0);
  }, [grouping, list, matches, order]);
  const fixed = grouping === "songs" ? 0 : shown.filter(({ track }) => !canMove(track)).length;
  const arriving = useMemo(() => {
    const before = new Set(saved?.items.map(({ track }) => track.uri));
    return new Set(all.map(({ track }) => track.uri).filter((uri) => !before.has(uri)));
  }, [all, saved]);
  // Counted in rows, so removing a song that's in here twice counts as two.
  const added = all.filter(({ track }) => arriving.has(track.uri)).length;
  const leaving = (saved?.items.length ?? 0) + added - all.length;

  const length = all.reduce((sum, { track }) => sum + track.durationMs, 0);
  // Only songs still on screen count as selected, so a hidden one never moves by surprise.
  const chosen = useMemo(() => {
    if (!selected) return NONE;
    return new Set(shown.map(({ track }) => track.uri).filter((uri) => selected.has(uri)));
  }, [selected, shown]);

  const stopFinding = () => {
    setFilter("");
    setFinding(false);
  };
  // With nothing left to look through, start afresh when songs come back.
  if (finding && all.length === 0) stopFinding();

  const tint = id === LIKED_SONGS ? "var(--green)" : albums[0] && artFor(albums[0]).background;

  return (
    <section
      className={styles.pane}
      style={{ "--tint": tint } as CSSProperties}
      aria-label={name}
      tabIndex={-1}
      data-focus-home
      data-slot={slot}
      data-drop-list={id}
      data-over={drag ? (drag.refusal === null ? "ready" : "refused") : undefined}
    >
      <header
        className={styles.header}
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest("button, input")) return;
          beginDrag(event, () => ({ kind: "playlist", id, name, albums }));
        }}
      >
        <Mosaic albums={albums} liked={id === LIKED_SONGS} className={styles.art} />
        <div className={styles.heading}>
          <h2>{name}</h2>
          <p>
            {songs(list ? all.length : playlist.total)}
            {(added > 0 || leaving > 0) && (
              <span className={styles.delta}>
                {added > 0 && <span data-kind="in">+{added}</span>}
                {leaving > 0 && <span data-kind="out">−{leaving}</span>}
                <span className="visually-hidden">waiting to be saved</span>
              </span>
            )}
            {list && all.length > 0 && <span className={styles.length}>, {formatLength(length)}</span>}
          </p>
        </div>
        <div className={styles.tools}>
          {list && all.length > 0 && (
            <button
              ref={findButton}
              type="button"
              className={styles.tool}
              aria-label={`Search ${name}`}
              aria-expanded={finding}
              title="Find in this playlist"
              onClick={() => (finding ? stopFinding() : setFinding(true))}
            >
              <Icon name="search" />
            </button>
          )}
          {list && all.length > 0 && <SortMenu {...props} list={list} order={order} onOrder={setOrder} />}
          {list && <PaneMenu {...props} list={list} onSelectAll={() => onSelect(movableUris(all))} />}
          <button type="button" className={styles.tool} aria-label={`Close ${name}`} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
      </header>

      {finding && list && all.length > 0 && (
        <SearchField
          className={styles.filter}
          label={`Find in ${name}`}
          placeholder="Find an artist or song"
          autoFocus
          value={filter}
          onChange={setFilter}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            stopFinding();
            findButton.current?.focus();
          }}
        />
      )}

      {grouping === "songs" && list && shown.length > 0 && artists.length === 0 && (
        <Columns {...props} list={list} />
      )}

      <div className={styles.scroller} data-scroller>
        {/* Scrolls with the songs, so that it never takes all their room. */}
        {artists.length > 0 && (
          <div className={styles.artists}>
            <ArtistGrid label="Artists found">
              {artists.map((artist) => (
                <li key={artist.name}>
                  <ArtistCard
                    artist={artist.name}
                    tracks={artist.tracks}
                    title="Drag to move every song, or click to choose where they go"
                    onPointerDown={(event) =>
                      beginDrag(event, () => ({ kind: "tracks", from: id, tracks: artist.tracks }))
                    }
                    onClick={() => onSend(artist.tracks.map(({ uri }) => uri), false)}
                  >
                    {songs(artist.tracks.length)}
                  </ArtistCard>
                </li>
              ))}
            </ArtistGrid>
            <p>Drag an artist to another playlist to take all their songs.</p>
          </div>
        )}
        {!list ? (
          <Empty icon="lock" title="Only the owner can open this playlist">
            Spotify keeps its songs private from other apps.
          </Empty>
        ) : all.length === 0 ? (
          <Empty icon="plus" title="Nothing here yet">
            Drag some songs in to get it started.
          </Empty>
        ) : shown.length === 0 ? (
          <Empty icon="search" title="No matches">
            Nothing in {name} matches “{filter}”.
          </Empty>
        ) : grouping === "artists" ? (
          <>
            <ArtistList listId={id} name={name} artists={groups} arriving={arriving} onSend={onSend} />
            {fixed > 0 && (
              <p className={styles.fixed}>
                {fixed === 1 ? "1 item that can’t be moved is" : `${fixed} items that can’t be moved are`} only shown
                with the songs.
              </p>
            )}
          </>
        ) : (
          <TrackList
            listId={id}
            name={name}
            items={shown}
            filter={filter}
            arriving={arriving}
            selected={chosen}
            helpId={helpId}
            onSelect={onSelect}
            onToggle={(uri) => {
              // Works on the whole selection, including songs the filter hides.
              const all = new Set(selected);
              if (!all.delete(uri)) all.add(uri);
              onSelect([...all]);
            }}
            onSend={onSend}
          />
        )}
        <span className={styles.landing} data-landing-spot />
      </div>

      {chosen.size > 0 && !drag && (
        <div className={styles.selection} role="group" aria-label="Selected songs">
          <b>
            {chosen.size}
            <span> selected</span>
          </b>
          <button type="button" title="Move to a playlist (M)" onClick={() => onSend([...chosen], false)}>
            Move<span> to…</span>
          </button>
          <button type="button" title="Copy to a playlist (C)" onClick={() => onSend([...chosen], true)}>
            Copy<span> to…</span>
          </button>
          <button type="button" aria-label="Clear selection" onClick={() => onSelect([])}>
            <Icon name="close" size={15} />
          </button>
        </div>
      )}

      {drag && drag.payload.kind !== "playlist" && (
        <p className={styles.promise} data-top={!drag.up || drag.payload.tracks.length === 1 || undefined}>
          {drag.refusal ??
            `${drag.copy ? "Copy" : "Move"} ${songs(drag.payload.tracks.length)} here`}
          {!drag.refusal && !drag.copy && <small>Hold Alt or ⌥ to copy instead</small>}
        </p>
      )}
    </section>
  );
}

const COLUMNS: readonly { key: SortKey; label: string; by: string }[] = [
  { key: "title", label: "Title", by: "title" },
  { key: "album", label: "Album", by: "album" },
  { key: "duration", label: "Time", by: "length" },
];

/** The headings over the songs. Clicking one sorts by it, and clicking again turns the order around. */
function Columns({ playlist: { id, name }, list, onChange }: PaneProps & { list: List }) {
  const sortable = canSort(list) && list.items.length > 1;
  const columns = useMemo(() => {
    const isInOrder = (key: SortKey, descending: boolean) =>
      sortable && planSort(list, key, descending).writes.length === 0;
    return COLUMNS.map((column) => {
      const up = isInOrder(column.key, false);
      return { ...column, up, down: !up && isInOrder(column.key, true) };
    });
  }, [list, sortable]);
  return (
    <div className={styles.columns}>
      {columns.map(({ key, label, by, up, down }) => (
        <button
          key={key}
          type="button"
          disabled={!sortable}
          aria-label={`${label}${up ? ", in order" : down ? ", in reverse order" : ""}. Sort ${name} by ${by}`}
          title={sortable ? `Sort by ${by}` : undefined}
          onClick={() => onChange({ kind: "sort", listId: id, key, descending: up })}
        >
          {label}
          {(up || down) && (up ? " ↑" : " ↓")}
        </button>
      ))}
    </div>
  );
}

function SortMenu({
  grouping,
  playlist: { id, name },
  list,
  order,
  onOrder,
  onChange,
  onShowSongs,
}: PaneProps & { list: List; order: ArtistOrder; onOrder(order: ArtistOrder): void }) {
  return (
    <Popover label={`Sort ${name}`} icon="sort" text="Sort" guide="sort" className={`${styles.tool} ${styles.sort}`}>
      {grouping === "artists" && (
        <>
          <h3>Show artists by</h3>
          {(["songs", "name"] as const).map((key) => (
            <button key={key} type="button" aria-pressed={key === order} onClick={() => onOrder(key)}>
              {key === "songs" ? "Most songs" : "Name, A to Z"}
            </button>
          ))}
        </>
      )}
      <h3>Put the songs in order</h3>
      {canSort(list) ? (
        SORTS.map(({ key, descending, label }) => (
          <button
            key={label}
            type="button"
            disabled={list.items.length < 2}
            onClick={() => {
              onChange({ kind: "sort", listId: id, key, descending });
              // A new order can't be seen among the artists.
              onShowSongs();
            }}
          >
            {label}
          </button>
        ))
      ) : (
        <p>
          {id === LIKED_SONGS
            ? "Spotify always keeps Liked Songs newest first."
            : "This playlist has local files, which Spotify can’t add back in a new order."}
        </p>
      )}
    </Popover>
  );
}

function PaneMenu({
  grouping,
  playlist: { id, name },
  list,
  onChange,
  onSend,
  onLook,
  onSelectAll,
}: PaneProps & { list: List; onSelectAll(): void }) {
  const liked = id === LIKED_SONGS;
  const movable = useMemo(() => [...new Set(movableUris(list.items))], [list]);
  const extra = useMemo(() => {
    if (liked) return 0;
    const [count] = planRemoveDuplicates(list).counts;
    return count ? count.before - count.after : 0;
  }, [liked, list]);
  return (
    <Popover label={`Options for ${name}`} icon="more" className={styles.tool}>
      {grouping === "songs" && (
        <button type="button" disabled={list.items.length === 0} onClick={() => onSelectAll()}>
          Select every song
        </button>
      )}
      <button type="button" disabled={movable.length === 0} onClick={() => onSend(movable, false)}>
        Move every song to…
      </button>
      <button type="button" disabled={movable.length === 0} onClick={() => onSend(movable, true)}>
        Copy every song to…
      </button>
      {list.items.some(({ track }) => !canMove(track)) && (
        <p>Podcasts, local files and songs Spotify can’t play stay where they are.</p>
      )}
      {!liked && (
        <button type="button" disabled={extra === 0} onClick={() => onChange({ kind: "dedupe", listId: id })}>
          {extra === 0 ? "No duplicates" : `Remove ${extra === 1 ? "1 duplicate" : `${extra} duplicates`}`}
        </button>
      )}
      <button type="button" onClick={() => onLook("compare")}>
        Compare with…
      </button>
      <button type="button" disabled={list.items.length === 0} onClick={() => onLook("stats")}>
        Stats
      </button>
    </Popover>
  );
}

function Empty({
  icon,
  title,
  children,
}: {
  icon: "lock" | "plus" | "search";
  title: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      <Icon name={icon} size={26} />
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}

function movableUris(all: List["items"]): string[] {
  return all.filter(({ track }) => canMove(track)).map(({ track }) => track.uri);
}
