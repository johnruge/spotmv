import { useId, useState } from "react";
import { albumsOf, Cover, CoverStack } from "@/components/ui/cover";
import { Icon } from "@/components/ui/icons";
import type { ArtistMatch } from "@/lib/music/search";
import styles from "./artist-list.module.css";
import { useBeginDrag } from "./drag";
import rows from "./rows.module.css";
import { formatTime, songs } from "./words";

/**
 * A playlist as a list of its artists. Dragging one takes all their songs, and
 * clicking one shows them.
 */
export function ArtistList({
  listId,
  name,
  artists,
  arriving,
  onSend,
}: {
  listId: string;
  name: string;
  artists: readonly ArtistMatch[];
  /** Songs that aren't in the saved playlist yet. */
  arriving: ReadonlySet<string>;
  /** Opens the list of places to send songs to. */
  onSend(uris: readonly string[], copy: boolean): void;
}) {
  const beginDrag = useBeginDrag();
  const idBase = useId();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

  function toggle(artist: string) {
    const next = new Set(open);
    if (!next.delete(artist)) next.add(artist);
    setOpen(next);
  }

  return (
    <ul className={styles.list} aria-label={`Artists in ${name}`}>
      {artists.map(({ name: artist, tracks }, i) => {
        const isOpen = open.has(artist);
        const added = tracks.filter(({ uri }) => arriving.has(uri)).length;
        const songsId = `${idBase}-${i}`;
        return (
          <li key={artist}>
            <div className={styles.artist}>
              <button
                type="button"
                className={rows.row}
                data-first-focus={i === 0 || undefined}
                aria-expanded={isOpen}
                aria-controls={isOpen ? songsId : undefined}
                data-uris={tracks.map(({ uri }) => uri).join(" ")}
                onPointerDown={(event) => beginDrag(event, () => ({ kind: "tracks", from: listId, tracks }))}
                onClick={() => toggle(artist)}
              >
                <CoverStack albums={albumsOf(tracks.map((track) => ({ track })))} />
                <span className={rows.text}>
                  <b>{artist}</b>
                  <small>
                    {songs(tracks.length)}
                    {added > 0 && <span className={styles.added}> {added} new</span>}
                  </small>
                </span>
                <Icon name="chevron" size={16} className={styles.chevron} />
              </button>
              <button
                type="button"
                className={styles.send}
                aria-label={`Move ${artist} to a playlist`}
                title="Move to a playlist"
                onClick={() => onSend(tracks.map(({ uri }) => uri), false)}
              >
                <Icon name="send" size={17} />
              </button>
            </div>
            {isOpen && (
              <ul id={songsId} className={styles.songs} aria-label={`Songs by ${artist}`}>
                {tracks.map((track) => (
                  <li key={track.uri}>
                    <button
                      type="button"
                      className={rows.row}
                      title="Drag it, or click to choose where it goes"
                      data-uri={track.uri}
                      onPointerDown={(event) =>
                        beginDrag(event, () => ({ kind: "tracks", from: listId, tracks: [track] }))
                      }
                      onClick={() => onSend([track.uri], false)}
                    >
                      <Cover album={track.album} />
                      <span className={rows.text}>
                        <b>{track.name}</b>
                        <small>{track.album}</small>
                      </span>
                      <span className={styles.time}>{formatTime(track.durationMs)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
