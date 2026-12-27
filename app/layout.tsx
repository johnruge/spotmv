import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Backdrop } from "@/components/ui/backdrop";
import "./globals.css";

// Downloaded when the app is built, so visitors never contact Google.
const font = Figtree({ subsets: ["latin", "latin-ext"], variable: "--font" });

export const metadata: Metadata = {
  title: "spotmv",
  description: "Move every song by an artist from one Spotify playlist to another in one drag.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Render every page per request. A page built ahead of time has no nonce, so
  // the Content-Security-Policy would block its scripts.
  await connection();

  return (
    <html lang="en" className={font.variable}>
      <body>
        <Backdrop />
        {children}
      </body>
    </html>
  );
}
