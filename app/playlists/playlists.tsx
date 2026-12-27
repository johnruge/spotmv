"use client";

import { useState } from "react";
import { Desk } from "@/components/desk/desk";
import { Popover } from "@/components/desk/popover";
import { RemoteHistory, RemoteMusicService } from "@/lib/music/remote";
import styles from "./page.module.css";

/** The same screen as the demo, on the user's real playlists. */
export function Playlists() {
  const [service] = useState(() => new RemoteMusicService());
  const [history] = useState(() => new RemoteHistory());
  return (
    <Desk service={service} history={history}>
      <Popover label="Your Spotify" icon="person" className={styles.button}>
        <p>Connected to your Spotify. Changes you apply here are real.</p>
        <button
          type="button"
          onClick={() => {
            const reload = () => window.location.reload();
            fetch("/api/disconnect", { method: "POST" }).then(reload, reload);
          }}
        >
          Disconnect
        </button>
        <p>Deletes your sign-in and history from this computer.</p>
      </Popover>
    </Desk>
  );
}
