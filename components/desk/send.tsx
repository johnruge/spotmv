import { useMemo, useState } from "react";
import { albumsOf, Mosaic } from "@/components/ui/cover";
import { Icon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { matcher } from "@/lib/music/search";
import { LIKED_SONGS, type Playlist } from "@/lib/music/service";
import type { Change, Lists } from "@/lib/music/staging";
import styles from "./send.module.css";
import { songs } from "./words";

/** Songs on their way somewhere, picked without dragging them. */
export type Parcel =
  | {
      readonly kind: "tracks";
      readonly from: string;
      readonly uris: readonly string[];
      readonly copy: boolean;
      readonly copyOnly?: boolean;
    }
  | { readonly kind: "artist"; readonly artist: string; readonly count: number; readonly copy: boolean };

/** The same as dragging, for the keyboard and small screens: choose a playlist from a list. */
export function Send({
  parcel,
  playlists,
  lists,
  onSend,
  onClose,
}: {
  parcel: Parcel;
  playlists: readonly Playlist[];
  lists: Lists;
  onSend(change: Change): void;
  onClose(): void;
}) {
  const [copy, setCopy] = useState(parcel.copy);
  const [query, setQuery] = useState("");
  const places = useMemo(() => {
    const matches = matcher(query);
    return playlists.filter(
      ({ id, owned, name }) =>
        owned && !(parcel.kind === "tracks" && parcel.from === id) && (!matches || matches(name)),
    );
  }, [playlists, parcel, query]);

  const what =
    parcel.kind === "artist"
      ? `${songs(parcel.count)} by ${parcel.artist}`
      : songs(parcel.uris.length);
  const title = `${copy ? "Copy" : "Move"} ${what} to`;

  function choose(to: string) {
    onSend(
      parcel.kind === "artist"
        ? { kind: "collect", artist: parcel.artist, to, copy }
        : { kind: copy ? "copy" : "move", from: parcel.from, to, uris: parcel.uris },
    );
  }

  return (
    <Sheet label={title} onClose={onClose}>
      <header className={styles.header}>
        <h2>{title}</h2>
        {!(parcel.kind === "tracks" && parcel.copyOnly) && (
          <div className={styles.modes} role="group" aria-label="Move or copy">
            <button type="button" aria-pressed={!copy} onClick={() => setCopy(false)}>Move</button>
            <button type="button" aria-pressed={copy} onClick={() => setCopy(true)}>Copy</button>
          </div>
        )}
      </header>
      <form
        className={styles.search}
        onSubmit={(event) => {
          event.preventDefault();
          if (places[0]) choose(places[0].id);
        }}
      >
        <Icon name="search" size={16} />
        <input
          type="search"
          placeholder="Choose a playlist"
          aria-label="Find a playlist"
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </form>
      <ul className={styles.places} aria-label="Playlists">
        {places.map(({ id, name }) => (
          <li key={id}>
            <button type="button" onClick={() => choose(id)}>
              <Mosaic albums={albumsOf(lists.get(id)?.items ?? [])} liked={id === LIKED_SONGS} />
              <b>{name}</b>
              <small>{lists.get(id)?.items.length ?? 0}</small>
            </button>
          </li>
        ))}
        {places.length === 0 && <li className={styles.none}>No playlist by that name.</li>}
      </ul>
    </Sheet>
  );
}
