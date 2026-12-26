import { useCallback, useId } from "react";
import { readAll, type MusicService, type Playlist, type Track } from "@/lib/music/service";
import styles from "./playlist-screen.module.css";
import { useLoaded } from "./use-loaded";

/** One open playlist, with everything in it. */
export function TrackPane({ service, playlist }: { service: MusicService; playlist: Playlist }) {
  const headingId = useId();
  const { id, name } = playlist;
  const items = useLoaded(
    useCallback(() => readAll((offset) => service.listItems(id, offset)), [service, id]),
  );

  return (
    // Focusable, so the list can be scrolled with the keyboard.
    <section className={styles.pane} aria-labelledby={headingId} tabIndex={0}>
      <h2 id={headingId}>{name}</h2>
      {items.status === "loading" && <p className={styles.message} role="status">Loading…</p>}
      {items.status === "failed" && <p className={styles.message} role="alert">{items.message}</p>}
      {items.status === "ready" && items.value.length === 0 && (
        <p className={styles.message}>This playlist is empty.</p>
      )}
      {items.status === "ready" && items.value.length > 0 && (
        <table>
          <thead>
            <tr>
              <th scope="col">Title</th>
              <th scope="col">Album</th>
              <th scope="col" className={styles.time}>Time</th>
            </tr>
          </thead>
          <tbody>
            {items.value.map(({ track }, index) => (
              // A playlist can hold the same track twice, so the URI alone isn't unique.
              <tr key={`${index} ${track.uri}`}>
                <td>
                  <span className={styles.name}>{track.name}</span>
                  <span className={styles.detail}>{describeTrack(track)}</span>
                </td>
                <td>{track.album}</td>
                <td className={styles.time}>{formatTime(track.durationMs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** The artists, and anything that makes this different from an ordinary song. */
function describeTrack({ artists, kind, playable }: Track): string {
  const notes = [artists.join(", ")];
  if (kind === "episode") notes.push("Podcast episode");
  if (kind === "local") notes.push("Local file");
  if (!playable) notes.push("Unavailable");
  return notes.filter(Boolean).join(" · ");
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return `${hours ? `${hours}:${pad(minutes)}` : minutes}:${pad(seconds % 60)}`;
}
