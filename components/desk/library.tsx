import Link from "next/link";
import { useMemo, type Ref } from "react";
import { albumsOf, Cover, Mosaic } from "@/components/ui/cover";
import { Icon } from "@/components/ui/icons";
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

/** Every playlist, and the search across all of them. Each row takes songs dropped on it. */
export function LibraryPanel(props: Props) {
  const { playlists, saved, lists, open, drag, query, searchRef, onSearch, onToggle } = props;
  const isSearching = query.trim() !== "";
  // The playlists come back while something is dragged, because they're where it can go.
  const showResults = isSearching && (!drag || drag.payload.kind === "playlist");

  return (
    <aside className={styles.library} aria-label="Library">
      <Link href="/" className={styles.brand}>
        <span className={styles.mark} aria-hidden="true">
          <Icon name="arrow" size={16} strokeWidth="2.6" />
        </span>
        spotmv
      </Link>

      <div className={styles.search} role="search">
        <Icon name="search" size={16} />
        <input
          ref={searchRef}
          type="search"
          placeholder="Search every playlist"
          aria-label="Search every playlist"
          value={query}
          onChange={(event) => onSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onSearch("");
          }}
        />
        {!isSearching && <kbd>/</kbd>}
      </div>

      <div className={styles.views}>
        <ul className={styles.list} data-scroller data-away={showResults || undefined} aria-label="Playlists">
          {playlists.map((playlist) => (
            <li key={playlist.id}>
              <PlaylistRow
                playlist={playlist}
                count={lists.get(playlist.id)?.items.length ?? playlist.total}
                before={saved.get(playlist.id)?.items.length ?? playlist.total}
                albums={albumsOf(lists.get(playlist.id)?.items ?? [])}
                open={open.has(playlist.id)}
                drag={drag?.target?.kind === "list" && drag.target.id === playlist.id ? drag : null}
                onToggle={onToggle}
              />
            </li>
          ))}
        </ul>
        {isSearching && <Results {...props} away={!showResults} />}
      </div>
    </aside>
  );
}

function PlaylistRow({
  playlist: { id, name, owned },
  count,
  before,
  albums,
  open,
  drag,
  onToggle,
}: {
  playlist: Playlist;
  count: number;
  before: number;
  albums: readonly string[];
  open: boolean;
  drag: Drag | null;
  onToggle(id: string): void;
}) {
  const beginDrag = useBeginDrag();
  const change = count - before;
  return (
    <button
      type="button"
      className={styles.row}
      aria-pressed={open}
      data-drop-list={id}
      data-over={drag ? (drag.refusal === null ? "ready" : "refused") : undefined}
      onPointerDown={(event) => beginDrag(event, () => ({ kind: "playlist", id, name, albums }))}
      onClick={() => onToggle(id)}
    >
      <span data-landing-spot className={styles.art}>
        <Mosaic albums={albums} liked={id === LIKED_SONGS} />
      </span>
      <span className={styles.text}>
        <b>{name}</b>
        <small>{drag?.refusal ?? (owned ? songs(count) : "Someone else’s playlist")}</small>
      </span>
      {change !== 0 && (
        <span key={change} className={styles.change} data-less={change < 0 || undefined}>
          {change > 0 ? `+${change}` : `−${-change}`}
        </span>
      )}
      {!owned && <Icon name="lock" size={15} />}
    </button>
  );
}

function Results({
  playlists,
  lists,
  query,
  open,
  away,
  onToggle,
  onSendArtist,
  onSendSong,
}: Props & { away: boolean }) {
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
            {named.map(({ id, name }) => {
              const albums = albumsOf(lists.get(id)?.items ?? []);
              return (
                <li key={id}>
                  <button
                    type="button"
                    className={styles.row}
                    aria-pressed={open.has(id)}
                    onPointerDown={(event) =>
                      beginDrag(event, () => ({ kind: "playlist", id, name, albums }))
                    }
                    onClick={() => onToggle(id)}
                  >
                    <Mosaic albums={albums} liked={id === LIKED_SONGS} />
                    <span className={styles.text}>
                      <b>{name}</b>
                    </span>
                  </button>
                </li>
              );
            })}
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
