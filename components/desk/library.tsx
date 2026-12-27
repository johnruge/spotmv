import { useMemo, useState } from "react";
import { albumsOf, Mosaic } from "@/components/ui/cover";
import { Icon } from "@/components/ui/icons";
import { LIKED_SONGS, type Playlist } from "@/lib/music/service";
import type { Lists } from "@/lib/music/staging";
import { useBeginDrag, type Drag } from "./drag";
import styles from "./library.module.css";
import { Popover } from "./popover";
import rows from "./rows.module.css";
import { songs } from "./words";

export interface LibraryState {
  readonly playlists: readonly Playlist[];
  readonly saved: Lists;
  /** What the lists will hold once the waiting changes are saved. */
  readonly lists: Lists;
  readonly open: ReadonlySet<string>;
  readonly drag: Drag | null;
  onToggle(id: string): void;
}

const ORDERS = ["Library order", "A to Z", "Most songs"] as const;
type Order = (typeof ORDERS)[number];

/** Every playlist. Each one takes songs dropped on it, and opens with a click. */
export function LibraryPanel({
  library,
  narrow,
  spread,
  onNarrow,
}: {
  library: LibraryState;
  /** Shows only the covers. */
  narrow: boolean;
  /** Shows more at once on a phone, while there's something to drop on them. */
  spread: boolean;
  onNarrow(): void;
}) {
  const { playlists, saved } = library;
  const [order, setOrder] = useState<Order>("Library order");
  // Sorted by what is saved, so rows don't jump about while songs are being moved.
  const sorted = useMemo(() => {
    if (order === "A to Z") return playlists.toSorted((a, b) => a.name.localeCompare(b.name));
    if (order === "Library order") return playlists;
    const size = ({ id, total }: Playlist) => saved.get(id)?.items.length ?? total;
    return playlists.toSorted((a, b) => size(b) - size(a));
  }, [playlists, saved, order]);

  return (
    <aside className={styles.library} aria-label="Library" data-narrow={narrow || undefined} data-spread={spread || undefined}>
      <header className={styles.header}>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={!narrow}
          title={narrow ? "Expand your library" : "Shrink your library"}
          onClick={onNarrow}
        >
          <Icon name="sidebar" />
          <span>Your library</span>
        </button>
        <Popover label="Sort your library" icon="sort" className={styles.sort}>
          {ORDERS.map((name) => (
            <button key={name} type="button" aria-pressed={name === order} onClick={() => setOrder(name)}>
              {name}
            </button>
          ))}
        </Popover>
      </header>
      <ul className={styles.list} data-scroller aria-label="Playlists">
        {sorted.map((playlist) => (
          <PlaylistRow key={playlist.id} playlist={playlist} {...library} />
        ))}
      </ul>
    </aside>
  );
}

export function PlaylistRow({
  playlist: { id, name, owned, total },
  saved,
  lists,
  open,
  drag,
  onToggle,
}: LibraryState & { playlist: Playlist }) {
  const beginDrag = useBeginDrag();
  const list = lists.get(id);
  const albums = albumsOf(list?.items ?? []);
  const count = list?.items.length ?? total;
  const change = count - (saved.get(id)?.items.length ?? total);
  const over = drag?.target?.kind === "list" && drag.target.id === id ? drag : null;
  return (
    <li>
      <button
        type="button"
        className={rows.row}
        title={name}
        aria-pressed={open.has(id)}
        data-drop-list={id}
        data-over={over ? (over.refusal === null ? "ready" : "refused") : undefined}
        onPointerDown={(event) => beginDrag(event, () => ({ kind: "playlist", id, name, albums }))}
        onClick={() => onToggle(id)}
      >
        <span data-landing-spot className={rows.art}>
          <Mosaic albums={albums} liked={id === LIKED_SONGS} />
        </span>
        <span className={rows.text}>
          <b>{name}</b>
          <small>{owned ? songs(count) : "Someone else’s playlist"}</small>
        </span>
        {change !== 0 && (
          <span key={change} className={rows.change} data-less={change < 0 || undefined}>
            {change > 0 ? `+${change}` : `−${-change}`}
          </span>
        )}
        {!owned && <Icon name="lock" size={15} />}
      </button>
    </li>
  );
}
