import { useMemo, useState } from "react";
import { albumsOf, Mosaic } from "@/components/ui/cover";
import { SearchField } from "@/components/ui/search-field";
import { matcher } from "@/lib/music/search";
import { LIKED_SONGS, type Playlist } from "@/lib/music/service";
import type { Lists } from "@/lib/music/staging";
import styles from "./send.module.css";

/** A list of playlists to choose one from. Enter takes the first. */
export function PlaylistPicker({
  playlists,
  lists,
  onPick,
}: {
  playlists: readonly Playlist[];
  lists: Lists;
  onPick(id: string): void;
}) {
  const [query, setQuery] = useState("");
  const places = useMemo(() => {
    const matches = matcher(query);
    return matches ? playlists.filter(({ name }) => matches(name)) : playlists;
  }, [playlists, query]);
  return (
    <>
      <form
        className={styles.search}
        onSubmit={(event) => {
          event.preventDefault();
          if (places[0]) onPick(places[0].id);
        }}
      >
        <SearchField
          label="Find a playlist"
          placeholder="Choose a playlist"
          data-first-focus
          value={query}
          onChange={setQuery}
        />
      </form>
      <ul className={styles.places} aria-label="Playlists">
        {places.map(({ id, name }) => (
          <li key={id}>
            <button type="button" onClick={() => onPick(id)}>
              <Mosaic albums={albumsOf(lists.get(id)?.items ?? [])} liked={id === LIKED_SONGS} />
              <b>{name}</b>
              <small>{lists.get(id)?.items.length ?? 0}</small>
            </button>
          </li>
        ))}
        {places.length === 0 && <li className={styles.none}>No playlist by that name.</li>}
      </ul>
    </>
  );
}
