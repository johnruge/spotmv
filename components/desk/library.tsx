import Link from "next/link";
import { useMemo, type Ref } from "react";
import { Brand } from "@/components/ui/brand";
import { albumsOf, Cover, Mosaic } from "@/components/ui/cover";
import { Icon } from "@/components/ui/icons";
import { SearchField } from "@/components/ui/search-field";
import { searchLibrary, type ArtistMatch } from "@/lib/music/search";
import { LIKED_SONGS, type Playlist, type Track } from "@/lib/music/service";
import type { Lists } from "@/lib/music/staging";
import { useBeginDrag, type Drag } from "./drag";
import styles from "./library.module.css";
import { playlists as countPlaylists, songs } from "./words";

const MAX_SONGS = 12;

interface Props {
  readonly playlists: readonly Playlist[];
  readonly saved: Lists;
  /** What the lists will hold once the waiting changes are saved. */
  readonly lists: Lists;
  readonly open: ReadonlySet<string>;
  readonly drag: Drag | null;
  readonly query: string;
  readonly searchRef: Ref<HTMLInputElement>;
  onSearch(query: string): void;
  onToggle(id: string): void;
  onSendArtist(artist: ArtistMatch): void;
  onSendSong(track: Track, from: string): void;
}

type RowProps = Pick<Props, "saved" | "lists" | "open" | "drag" | "onToggle">;

/** Every playlist, and the search across all of them. Each row takes songs dropped on it. */
export function LibraryPanel(props: Props) {
  const { playlists, saved, lists, open, drag, query, searchRef, onSearch, onToggle } = props;
  const row = { saved, lists, open, drag, onToggle };
  const isSearching = query.trim() !== "";
  // The playlists come back while something is dragged, because they're where it can go.
  const showResults = isSearching && (!drag?.underway || drag.payload.kind === "playlist");

  return (
    <aside className={styles.library} aria-label="Library">
      <Link href="/" className={styles.brand}>
        <Brand />
      </Link>

      <SearchField
        className={styles.search}
        inputRef={searchRef}
        label="Search every playlist"
        placeholder="Search all songs"
        value={query}
        onChange={onSearch}
        onKeyDown={(event) => {
          if (event.key === "Escape") onSearch("");
        }}
      >
        {!isSearching && <kbd>/</kbd>}
      </SearchField>

      <div className={styles.views}>
        <ul className={styles.list} data-scroller data-away={showResults || undefined} aria-label="Playlists">
          {playlists.map((playlist) => (
            <PlaylistRow key={playlist.id} playlist={playlist} {...row} />
          ))}
        </ul>
        {isSearching && <Results {...props} row={row} away={!showResults} />}
      </div>
    </aside>
  );
}

function PlaylistRow({
  playlist: { id, name, owned, total },
  saved,
  lists,
  open,
  drag,
  onToggle,
}: RowProps & { playlist: Playlist }) {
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
        className={styles.row}
        aria-pressed={open.has(id)}
        data-drop-list={id}
        data-over={over ? (over.refusal === null ? "ready" : "refused") : undefined}
        onPointerDown={(event) => beginDrag(event, () => ({ kind: "playlist", id, name, albums }))}
        onClick={() => onToggle(id)}
      >
        <span data-landing-spot className={styles.art}>
          <Mosaic albums={albums} liked={id === LIKED_SONGS} />
        </span>
        <span className={styles.text}>
          <b>{name}</b>
          <small>{owned ? songs(count) : "Someone else’s playlist"}</small>
        </span>
        {change !== 0 && (
          <span key={change} className={styles.change} data-less={change < 0 || undefined}>
            {change > 0 ? `+${change}` : `−${-change}`}
          </span>
        )}
        {!owned && <Icon name="lock" size={15} />}
      </button>
    </li>
  );
}

function Results({
  playlists,
  lists,
  query,
  row,
  away,
  onSendArtist,
  onSendSong,
}: Props & { row: RowProps; away: boolean }) {
  const beginDrag = useBeginDrag();
  const found = useMemo(() => searchLibrary(playlists, lists, query), [playlists, lists, query]);
  const { artists, playlists: named } = found;
  const nothing = artists.length + found.songs.length + named.length === 0;

  return (
    <div className={styles.results} data-scroller data-away={away || undefined} aria-label="Search results" role="region">
      {nothing && <p className={styles.nothing}>Nothing matches “{query.trim()}”.</p>}

      {artists.length > 0 && (
        <section>
          <h2>Artists</h2>
          <ul>
            {artists.map((artist) => (
              <li key={artist.name}>
                <button
                  type="button"
                  className={styles.row}
                  onPointerDown={(event) =>
                    beginDrag(event, () => ({ kind: "artist", artist: artist.name, tracks: artist.tracks }))
                  }
                  onClick={() => onSendArtist(artist)}
                >
                  <span className={styles.stack} aria-hidden="true">
                    {albumsOf(artist.tracks.map((track) => ({ track }))).slice(0, 3).map((album) => (
                      <Cover key={album} album={album} />
                    ))}
                  </span>
                  <span className={styles.text}>
                    <b>{artist.name}</b>
                    <small>
                      {songs(artist.tracks.length)} in {countPlaylists(artist.listCount)}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className={styles.hint}>Drag an artist to gather all their songs in one playlist.</p>
        </section>
      )}

      {named.length > 0 && (
        <section>
          <h2>Playlists</h2>
          <ul>
            {named.map((playlist) => (
              <PlaylistRow key={playlist.id} playlist={playlist} {...row} />
            ))}
          </ul>
        </section>
      )}

      {found.songs.length > 0 && (
        <section>
          <h2>Songs</h2>
          <ul>
            {found.songs.slice(0, MAX_SONGS).map(({ track, listId }) => (
              <li key={track.uri}>
                <button
                  type="button"
                  className={styles.row}
                  onPointerDown={(event) =>
                    beginDrag(event, () => ({ kind: "tracks", from: listId, tracks: [track], copyOnly: true }))
                  }
                  onClick={() => onSendSong(track, listId)}
                >
                  <Cover album={track.album} />
                  <span className={styles.text}>
                    <b>{track.name}</b>
                    <small>{track.artists.join(", ")}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className={styles.hint}>
            {found.songs.length > MAX_SONGS && `${found.songs.length - MAX_SONGS} more. Keep typing to narrow it down. `}
            Dragging a song from here copies it.
          </p>
        </section>
      )}
    </div>
  );
}
