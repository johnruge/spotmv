"use client";

import { useEffect, useMemo, useState } from "react";
import { Desk } from "@/components/desk/desk";
import { Popover } from "@/components/desk/popover";
import type { Permission } from "@/components/desk/use-desk";
import { clearPending, keepOpen, keepPending, readOpen, readPending } from "@/lib/music/pending";
import { RemoteHistory, RemoteMusicService } from "@/lib/music/remote";
import styles from "./page.module.css";

/** The same screen as the demo, on the user's real playlists. */
export function Playlists({ canEdit, agreedTo }: { canEdit: boolean; agreedTo: string | null }) {
  const [service] = useState(() => new RemoteMusicService());
  const [history] = useState(() => new RemoteHistory());
  const [pending] = useState(readPending);
  const [open] = useState(readOpen);
  useEffect(() => {
    clearPending();
    window.history.replaceState(null, "", "/playlists");
    // Pressing Back on Spotify's page shows this one as it was, with its changes still in it.
    const onShow = (event: PageTransitionEvent) => event.persisted && clearPending();
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
  const permission = useMemo<Permission>(
    () => ({
      granted: canEdit,
      agreedTo,
      pending,
      ask(waiting) {
        clearPending();
        if (waiting) keepPending(waiting);
        // Not a page of this app but a redirect to Spotify, so the browser has to go there itself.
        window.location.assign(new URL(`/connect?edit=${waiting?.id ?? ""}`, window.location.origin));
      },
    }),
    [canEdit, agreedTo, pending],
  );

  return (
    <Desk service={service} history={history} permission={permission} initialOpen={open} onOpen={keepOpen}>
      <Popover label="Your Spotify" icon="person" className={styles.button}>
        <p>Connected to your Spotify. Changes you apply here are real.</p>
        <button
          type="button"
          onClick={() => {
            sessionStorage.clear();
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
