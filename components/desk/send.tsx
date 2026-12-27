import { useMemo, useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import type { Playlist } from "@/lib/music/service";
import type { Change, Lists } from "@/lib/music/staging";
import { PlaylistPicker } from "./playlist-picker";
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
  const places = useMemo(
    () => playlists.filter(({ id, owned }) => owned && !(parcel.kind === "tracks" && parcel.from === id)),
    [playlists, parcel],
  );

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
      <PlaylistPicker playlists={places} lists={lists} onPick={choose} />
    </Sheet>
  );
}
