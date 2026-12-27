"use client";

import { useEffect, useMemo, useState } from "react";
import { Desk } from "@/components/desk/desk";
import { Popover } from "@/components/desk/popover";
import type { Permission } from "@/components/desk/use-desk";
import { clearPending, keepPending, readPending } from "@/lib/music/pending";
import { RemoteHistory, RemoteMusicService } from "@/lib/music/remote";
import styles from "./page.module.css";

/** The same screen as the demo, on the user's real playlists. */
export function Playlists({ canEdit }: { canEdit: boolean }) {
  const [service] = useState(() => new RemoteMusicService());
  const [history] = useState(() => new RemoteHistory());
  const [pending] = useState(readPending);
  useEffect(clearPending, []);
  const permission = useMemo<Permission>(
    () => ({
      granted: canEdit,
      pending,
      ask(waiting) {
        if (waiting) keepPending(waiting);
        // Not a page of this app but a redirect to Spotify, so the browser has to go there itself.
        window.location.assign(new URL("/connect?edit", window.location.origin));
      },
    }),
    [canEdit, pending],
  );

  return (
    <Desk service={service} history={history} permission={permission}>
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
