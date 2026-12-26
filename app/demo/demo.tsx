"use client";

import { useState } from "react";
import { PlaylistScreen } from "@/components/playlist-screen";
import { DEMO_LIBRARY } from "@/lib/music/demo-library";
import { FakeMusicService } from "@/lib/music/fake";

/**
 * The fake runs in the browser, so every visitor has their own library and
 * reloading the page starts again. Nothing is sent to the server.
 */
export function Demo() {
  const [service] = useState(() => new FakeMusicService(DEMO_LIBRARY));
  return <PlaylistScreen service={service} />;
}
