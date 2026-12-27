import { useMemo, useState, type ReactNode } from "react";
import buttons from "@/components/ui/button.module.css";
import { Cover } from "@/components/ui/cover";
import { Icon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { compareLists } from "@/lib/music/insight";
import { canMove } from "@/lib/music/move";
import type { Playlist, Track } from "@/lib/music/service";
import type { Change, Lists } from "@/lib/music/staging";
import styles from "./insight.module.css";
import { PlaylistPicker } from "./playlist-picker";
import review from "./review.module.css";
import { songs } from "./words";

/** Pick another playlist, then see which songs the two share and which only one has. */
export function Compare({
  playlist,
  playlists,
  lists,
  onCopy,
  onClose,
}: {
  playlist: Playlist;
  playlists: readonly Playlist[];
  lists: Lists;
  onCopy(change: Change): void;
  onClose(): void;
}) {
  const [other, setOther] = useState<Playlist | null>(null);
  const title = other ? `${playlist.name} and ${other.name}` : `Compare ${playlist.name} with`;
  return (
    <Sheet key={other?.id ?? "pick"} label={title} onClose={onClose}>
      <header className={review.header}>
        <h2>{title}</h2>
        <button type="button" className={review.close} aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      {other ? (
        <Result a={playlist} b={other} lists={lists} onCopy={onCopy} />
      ) : (
        <PlaylistPicker
          playlists={playlists.filter(({ id }) => id !== playlist.id && lists.has(id))}
          lists={lists}
          onPick={(id) => setOther(playlists.find((p) => p.id === id) ?? null)}
        />
      )}
    </Sheet>
  );
}

function Result({ a, b, lists, onCopy }: { a: Playlist; b: Playlist; lists: Lists; onCopy(change: Change): void }) {
  const { both, onlyA, onlyB } = useMemo(
    () => compareLists(lists.get(a.id)!, lists.get(b.id)!),
    [lists, a, b],
  );
  const copy = (from: Playlist, to: Playlist, tracks: readonly Track[]) => {
    const uris = tracks.filter(canMove).map(({ uri }) => uri);
    if (uris.length === 0) return null;
    return (
      <button
        type="button"
        className={buttons.quiet}
        aria-label={`Copy ${songs(uris.length)} to ${to.name}`}
        onClick={() => onCopy({ kind: "copy", from: from.id, to: to.id, uris })}
      >
        {/* The number is given when some of those listed can't be copied. */}
        Copy {uris.length < tracks.length && `${songs(uris.length)} `}to {to.name}
      </button>
    );
  };
  return (
    <div className={review.content}>
      <Songs title="In both" tracks={both} />
      <Songs title={`Only in ${a.name}`} tracks={onlyA}>
        {copy(a, b, onlyA)}
      </Songs>
      <Songs title={`Only in ${b.name}`} tracks={onlyB}>
        {copy(b, a, onlyB)}
      </Songs>
      <p className={styles.note}>
        The same song from another album or single counts as a different one. Podcasts, local files and
        songs Spotify can’t play aren’t copied.
      </p>
    </div>
  );
}

function Songs({ title, tracks, children }: { title: string; tracks: readonly Track[]; children?: ReactNode }) {
  return (
    <section className={styles.part} aria-label={title}>
      <header>
        <h3>
          {title} <small>{songs(tracks.length)}</small>
        </h3>
        {children}
      </header>
      {tracks.length > 0 && (
        <ul tabIndex={0} aria-label={`Songs: ${title}`}>
          {tracks.map(({ uri, name, artists, album }) => (
            <li key={uri}>
              <Cover album={album} />
              <span>
                <b>{name}</b>
                <small>{artists.join(", ")}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
