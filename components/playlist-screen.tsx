"use client";

import { useCallback, useState } from "react";
import { LIKED_SONGS, readAll, type MusicService, type Playlist } from "@/lib/music/service";
import styles from "./playlist-screen.module.css";
import { TrackPane } from "./track-pane";
import { useLoaded } from "./use-loaded";

const SIDES = ["left", "right"] as const;
type Side = (typeof SIDES)[number];
type OpenLists = Readonly<Record<Side, Playlist | null>>;

/** Every playlist in a sidebar, and two of them open side by side. */
export function PlaylistScreen({ service }: { service: MusicService }) {
  const [open, setOpen] = useState<OpenLists>({ left: null, right: null });
  const playlists = useLoaded(
    useCallback(
      async () => [
        await service.getPlaylist(LIKED_SONGS),
        ...(await readAll((offset) => service.listPlaylists(offset))),
      ],
      [service],
    ),
  );

  return (
    <main className={styles.screen}>
      <nav className={styles.sidebar} aria-labelledby="playlists-heading">
        <h1 id="playlists-heading">Playlists</h1>
        {playlists.status === "loading" && <p role="status">Loading playlists…</p>}
        {playlists.status === "failed" && <p role="alert">{playlists.message}</p>}
        {playlists.status === "ready" && (
          <ul>
            {playlists.value.map((playlist) => (
              <li key={playlist.id}>
                <div>
                  <span className={styles.name}>{playlist.name}</span>
                  <span className={styles.detail}>{countItems(playlist.total)}</span>
                </div>
                <div className={styles.sides}>
                  {SIDES.map((side) => (
                    <button
                      key={side}
                      type="button"
                      aria-label={`Open ${playlist.name} on the ${side}`}
                      aria-pressed={open[side]?.id === playlist.id}
                      onClick={() => setOpen((now) => openOn(now, side, playlist))}
                    >
                      {side === "left" ? "Left" : "Right"}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </nav>
      {SIDES.map((side) => {
        const playlist = open[side];
        return playlist ? (
          // The key gives each playlist a fresh pane, so one never shows another's songs.
          <TrackPane key={`${side} ${playlist.id}`} service={service} playlist={playlist} />
        ) : (
          <section key={side} className={styles.pane} aria-label={`Nothing open on the ${side}`}>
            <p className={styles.message}>Choose a playlist to open on the {side}.</p>
          </section>
        );
      })}
    </main>
  );
}

/** A playlist is never open twice: asking for it on the other side swaps the two. */
function openOn(open: OpenLists, side: Side, playlist: Playlist): OpenLists {
  const other = side === "left" ? "right" : "left";
  const swapped = open[other]?.id === playlist.id ? open[side] : open[other];
  return side === "left" ? { left: playlist, right: swapped } : { left: swapped, right: playlist };
}

function countItems(total: number): string {
  return total === 1 ? "1 item" : `${total} items`;
}
