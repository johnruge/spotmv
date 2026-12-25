import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "spotmv",
  description: "Move songs between your Spotify playlists.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Render every page per request. A page built ahead of time has no nonce, so
  // the Content-Security-Policy would block its scripts.
  await connection();

  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
