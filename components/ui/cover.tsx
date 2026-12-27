import { memo } from "react";
import { artFor, type Art } from "./cover-art";
import styles from "./cover.module.css";
import { Icon } from "./icons";

/** An album cover. Decorative: the name is always next to it. */
export const Cover = memo(function Cover({ album, className = "" }: { album: string; className?: string }) {
  const art = artFor(album);
  return (
    <svg className={`${styles.cover} ${className}`} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" fill={art.background} />
      <Drawing {...art} />
    </svg>
  );
});

function Drawing({ shape, accent, pattern, turn }: Art) {
  const rotate = `rotate(${Math.round(turn * 360)} 20 20)`;
  switch (pattern) {
    case 0: // A sun over water
      return (
        <>
          <circle cx={12 + turn * 16} cy="16" r="9" fill={shape} />
          <path d="M0 26q5-4 10 0t10 0 10 0 10 0v14H0Z" fill={accent} />
        </>
      );
    case 1: // Rings
      return (
        <g fill="none" strokeWidth="3.5">
          <circle cx={turn * 40} cy="40" r="10" stroke={accent} />
          <circle cx={turn * 40} cy="40" r="19" stroke={shape} />
          <circle cx={turn * 40} cy="40" r="28" stroke={accent} />
        </g>
      );
    case 2: // Two halves
      return (
        <g transform={rotate}>
          <path d="M8 20a12 12 0 0 1 24 0Z" fill={shape} />
          <path d="M8 22a12 12 0 0 0 24 0Z" fill={accent} />
        </g>
      );
    case 3: // Slanted bars
      return (
        <g transform={rotate}>
          <rect x="-10" y="8" width="60" height="6" fill={shape} />
          <rect x="-10" y="18" width="60" height="3" fill={accent} />
          <rect x="-10" y="25" width="60" height="8" fill={shape} />
        </g>
      );
    case 4: // Petals
      return (
        <g transform={rotate} fill={shape}>
          <ellipse cx="20" cy="11" rx="5" ry="8" />
          <ellipse cx="20" cy="29" rx="5" ry="8" />
          <ellipse cx="11" cy="20" rx="8" ry="5" />
          <ellipse cx="29" cy="20" rx="8" ry="5" />
          <circle cx="20" cy="20" r="4" fill={accent} />
        </g>
      );
    default: // Hills
      return (
        <>
          <circle cx={30 - turn * 18} cy="10" r="4.5" fill={accent} />
          <path d="M-4 40 14 14l18 26Z" fill={shape} />
          <path d="m14 40 14-18 16 18Z" fill={accent} opacity="0.85" />
        </>
      );
  }
}

/** Up to four covers in a square, or a heart for Liked Songs. */
export const Mosaic = memo(function Mosaic({
  albums,
  liked = false,
  className = "",
}: {
  albums: readonly string[];
  liked?: boolean;
  className?: string;
}) {
  const shown = albums.length >= 4 ? albums.slice(0, 4) : albums.slice(0, 1);
  if (liked) {
    return (
      <span className={`${styles.mosaic} ${styles.liked} ${className}`} aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 19.5S4.5 15 4.5 9.7A4 4 0 0 1 12 7.7a4 4 0 0 1 7.5 2C19.5 15 12 19.5 12 19.5Z" />
        </svg>
      </span>
    );
  }
  return (
    <span
      className={`${styles.mosaic} ${shown.length === 4 ? styles.four : ""} ${className}`}
      aria-hidden="true"
    >
      {shown.length > 0 ? (
        shown.map((album) => <Cover key={album} album={album} />)
      ) : (
        <Icon name="note" size={20} />
      )}
    </span>
  );
});

/** The covers of up to three albums, fanned out like cards. Stands for an artist. */
export function CoverStack({ albums, className = "" }: { albums: readonly string[]; className?: string }) {
  return (
    <span className={`${styles.stack} ${className}`} aria-hidden="true">
      {albums.slice(0, 3).map((album) => (
        <Cover key={album} album={album} />
      ))}
    </span>
  );
}

/** The first few different albums in a list. */
export function albumsOf(items: readonly { readonly track: { readonly album: string } }[]): string[] {
  const albums = new Set<string>();
  for (const { track } of items) {
    if (track.album) albums.add(track.album);
    if (albums.size === 4) break;
  }
  return [...albums];
}
