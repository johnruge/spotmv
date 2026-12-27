"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Desk, type Progress } from "@/components/desk/desk";
import { Popover } from "@/components/desk/popover";
import { DEMO_LIBRARY, DEMO_OPEN } from "@/lib/music/demo-library";
import { MemoryHistory } from "@/lib/music/history";
import { FakeMusicService } from "@/lib/music/fake";
import styles from "./demo.module.css";
import { Guide } from "./guide";

/** Real requests take time, so the demo's do too. */
class UnhurriedFake extends FakeMusicService {
  override async addTracks(...args: Parameters<FakeMusicService["addTracks"]>): Promise<void> {
    await pause();
    return super.addTracks(...args);
  }

  override async removeTracks(...args: Parameters<FakeMusicService["removeTracks"]>): Promise<void> {
    await pause();
    return super.removeTracks(...args);
  }

  override async replaceTracks(...args: Parameters<FakeMusicService["replaceTracks"]>): Promise<void> {
    await pause();
    return super.replaceTracks(...args);
  }
}

const TOUR = { progress: "start", finished: false } as const;

const pause = () => new Promise((resolve) => setTimeout(resolve, 70));

/**
 * The fake runs in the browser, so every visitor has their own library and
 * reloading the page starts again. Nothing is sent to the server.
 */
export function Demo() {
  const [{ service, history, visit }, setVisit] = useState(() => startVisit(0));
  const [{ progress, finished }, setTour] = useState<{ progress: Progress; finished: boolean }>(TOUR);
  // Sorting is the last thing it shows, so it leaves once something is tried after that.
  const onProgress = useCallback(
    (next: Progress) =>
      setTour((now) => ({ progress: next, finished: now.finished || (now.progress === "done" && next === "waiting") })),
    [],
  );
  const [guided, setGuided] = useState(true);

  return (
    <Desk
      key={visit}
      service={service}
      history={history}
      initialOpen={DEMO_OPEN}
      suggestion="SZA"
      onProgress={onProgress}
    >
      <div className={styles.demo}>
        <Link href="/setup">Use your own playlists</Link>
        <Popover label="Demo options" icon="flask" className={styles.button}>
          {!finished && (
            <button type="button" onClick={() => setGuided(!guided)}>
              {guided ? "Hide the pointer" : "Show me what to do"}
            </button>
          )}
          <button type="button" onClick={() => service.failAfterWrites(1)}>
            Drop the connection halfway
          </button>
          <p>The next save stops after one step, so you can see how it recovers.</p>
          <button
            type="button"
            onClick={() => {
              setVisit(startVisit(visit + 1));
              setTour(TOUR);
            }}
          >
            Start over
          </button>
          <Link href="/setup">Use your own playlists</Link>
        </Popover>
      </div>
      {guided && !finished && <Guide progress={progress} />}
    </Desk>
  );
}

function startVisit(visit: number) {
  return { service: new UnhurriedFake(DEMO_LIBRARY), history: new MemoryHistory(), visit };
}
