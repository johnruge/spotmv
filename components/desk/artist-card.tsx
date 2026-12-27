import type { ButtonHTMLAttributes, ReactNode } from "react";
import { albumsOf, CoverStack } from "@/components/ui/cover";
import type { Track } from "@/lib/music/service";
import styles from "./artist-card.module.css";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly artist: string;
  readonly tracks: readonly Track[];
  /** The line under the name. */
  readonly children: ReactNode;
}

/** An artist as a pile of their covers, which spreads when pointed at to show it can be picked up. */
export function ArtistCard({ artist, tracks, children, ...button }: Props) {
  // Their own albums go on top, ahead of the ones they only appear on.
  const own = tracks.filter(({ artists }) => artists[0] === artist);
  const albums = albumsOf([...own, ...tracks].map((track) => ({ track })));
  return (
    <button type="button" className={styles.card} {...button}>
      <CoverStack albums={albums} className={styles.art} />
      <b>{artist}</b> <small>{children}</small>
    </button>
  );
}

/** Lays cards out in as many columns as fit. */
export function ArtistGrid({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <ul className={styles.grid} aria-label={label}>
      {children}
    </ul>
  );
}
