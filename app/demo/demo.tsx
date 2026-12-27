"use client";

import { useState } from "react";
import { Desk } from "@/components/desk/desk";
import { Popover } from "@/components/desk/popover";
import { DEMO_LIBRARY, DEMO_OPEN } from "@/lib/music/demo-library";
import { FakeMusicService } from "@/lib/music/fake";
import styles from "./demo.module.css";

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

const pause = () => new Promise((resolve) => setTimeout(resolve, 250));

/**
 * The fake runs in the browser, so every visitor has their own library and
 * reloading the page starts again. Nothing is sent to the server.
 */
export function Demo() {
  const [{ service, visit }, setLibrary] = useState(() => ({
    service: new UnhurriedFake(DEMO_LIBRARY),
    visit: 0,
  }));

  return (
    <Desk
      key={visit}
      service={service}
      initialOpen={DEMO_OPEN}
      suggestion="Odalys Wren"
    >
      <div className={styles.demo}>
        <p>Demo, with invented music</p>
        <Popover label="Demo options" icon="flask" className={styles.button}>
          <button type="button" onClick={() => service.failAfterWrites(1)}>
            Drop the connection halfway
          </button>
          <p>The next save stops after one step, so you can see how it recovers.</p>
          <button
            type="button"
            onClick={() => setLibrary({ service: new UnhurriedFake(DEMO_LIBRARY), visit: visit + 1 })}
          >
            Start over
          </button>
        </Popover>
      </div>
    </Desk>
  );
}
