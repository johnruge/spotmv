import type { Metadata } from "next";
import { Demo } from "./demo";

export const metadata: Metadata = {
  title: "Demo - spotmv",
  description: "Try spotmv with invented playlists. No Spotify account needed.",
};

export default function DemoPage() {
  return <Demo />;
}
