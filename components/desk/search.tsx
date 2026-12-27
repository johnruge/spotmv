import { useEffect, useLayoutEffect, useMemo, useRef, type KeyboardEvent, type Ref } from "react";
import { albumsOf, Cover } from "@/components/ui/cover";
import { SearchField } from "@/components/ui/search-field";
import { artistsIn, searchLibrary, type ArtistMatch } from "@/lib/music/search";
import type { Track } from "@/lib/music/service";
import { useBeginDrag } from "./drag";
import { PlaylistRow, type LibraryState } from "./library";
import rows from "./rows.module.css";
import styles from "./search.module.css";
import { playlists as countPlaylists, songs } from "./words";

const MAX_ARTISTS = 8;
const MAX_SONGS = 12;

/**
 * Searches every playlist at once. The results float over the desk, and get out
 * of the way as soon as one is dragged so it can be dropped on what's behind.
 */
export function Search({
  library,
  query,
  open,
  inputRef,
  onQuery,
  onOpen,
  onSendArtist,
  onSendSong,
}: {
  library: LibraryState;
  query: string;
  open: boolean;
  inputRef: Ref<HTMLInputElement>;
  onQuery(query: string): void;
  onOpen(open: boolean): void;
  onSendArtist(artist: ArtistMatch): void;
  onSendSong(track: Track, from: string): void;
}) {
  const { playlists, lists } = library;
  const wrapper = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const beginDrag = useBeginDrag();
  const everyone = useMemo(() => artistsIn([...lists.values()]), [lists]);
  const found = useMemo(() => searchLibrary(playlists, lists, query), [playlists, lists, query]);
  const isSearching = query.trim() !== "";
  const artists = isSearching ? found.artists : everyone;
  const nothing = artists.length + found.songs.length + found.playlists.length === 0;

  // The best matches come first, so a new search starts from the top.
  useLayoutEffect(() => {
    results.current?.scrollTo(0, 0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    // Results behind a dialog stay, for whoever closes it to come back to.
    const isElsewhere = (target: EventTarget | null) =>
      target instanceof Element && !wrapper.current?.contains(target) && !target.closest("dialog");
    const onPointerDown = ({ target }: PointerEvent) => {
      if (isElsewhere(target)) onOpen(false);
    };
    const onFocusIn = ({ target }: FocusEvent) => {
      if (isElsewhere(target)) onOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [open, onOpen]);

  function onKeyDown(event: KeyboardEvent) {
    const input = wrapper.current?.querySelector("input");
    if (event.key === "Escape") {
      // The first Escape closes the results and the next one clears the search.
      event.preventDefault();
      if (!open) onQuery("");
      onOpen(false);
      input?.focus();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    if (!open) return onOpen(true);
    const stops = [...(wrapper.current?.querySelectorAll<HTMLElement>("input, button") ?? [])];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    stops[at + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
  }

  return (
    <div ref={wrapper} className={styles.search} tabIndex={-1} onKeyDown={onKeyDown}>
      <SearchField
        inputRef={inputRef}
        label="Search every playlist"
        placeholder="Search artists, songs and playlists"
        value={query}
        onChange={(text) => {
          onQuery(text);
          onOpen(true);
        }}
        onClick={() => onOpen(true)}
      >
        {!isSearching && <kbd aria-hidden="true">/</kbd>}
      </SearchField>
      <p className="visually-hidden" aria-live="polite">
        {open &&
          isSearching &&
          (nothing
            ? "Nothing matches"
            : `Found ${artists.length === 1 ? "1 artist" : `${artists.length} artists`}, ${countPlaylists(found.playlists.length)} and ${songs(found.songs.length)}`)}
      </p>

      {/* Hidden rather than removed: a drag that began on a result must not end. */}
      <div
        ref={results}
        className={styles.results}
        role="region"
        aria-label="Search results"
        data-scroller
        inert={!open}
      >
        {nothing && <p className={styles.note}>Nothing matches “{query.trim()}”.</p>}

        {artists.length > 0 && (
          <section>
            <h2>{isSearching ? "Artists" : "Your top artists"}</h2>
            <ul>
              {artists.slice(0, MAX_ARTISTS).map((artist) => (
                <li key={artist.name}>
                  <button
                    type="button"
                    className={rows.row}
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
                    <span className={rows.text}>
                      <b>{artist.name}</b>
                      <small>
                        {songs(artist.tracks.length)} in {countPlaylists(artist.listCount)}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {found.playlists.length > 0 && (
          <section>
            <h2>Playlists</h2>
            <ul>
              {found.playlists.map((playlist) => (
                <PlaylistRow key={playlist.id} playlist={playlist} {...library} />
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
                    className={rows.row}
                    onPointerDown={(event) =>
                      beginDrag(event, () => ({ kind: "tracks", from: listId, tracks: [track], copyOnly: true }))
                    }
                    onClick={() => onSendSong(track, listId)}
                  >
                    <Cover album={track.album} />
                    <span className={rows.text}>
                      <b>{track.name}</b>
                      <small>{track.artists.join(", ")}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {found.songs.length > MAX_SONGS && (
              <p className={styles.note}>
                {found.songs.length - MAX_SONGS} more. Keep typing to narrow it down.
              </p>
            )}
          </section>
        )}

        {!nothing && (
          <p className={styles.footer}>
            Drag an artist onto a playlist to gather all their songs there.
            {found.songs.length > 0 && " Dragging a single song copies it."}
          </p>
        )}
      </div>
    </div>
  );
}
