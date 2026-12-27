import type { Metadata } from "next";
import { Demo } from "./demo";

export const metadata: Metadata = {
  title: "Demo - spotmv",
  description: "Try spotmv with mock playlists.",
};

export default function DemoPage() {
  return <Demo />;
}
