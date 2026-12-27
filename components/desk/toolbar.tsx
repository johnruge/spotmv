import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icons";
import { VIEW_COUNTS } from "./layouts";
import styles from "./toolbar.module.css";

export type Density = "comfortable" | "compact";

export function Toolbar({
  count,
  density,
  libraryOpen,
  children,
  onCount,
  onDensity,
  onLibrary,
}: {
  count: number;
  density: Density;
  libraryOpen: boolean;
  children: ReactNode;
  onCount(count: number): void;
  onDensity(density: Density): void;
  onLibrary(): void;
}) {
  const compact = density === "compact";
  return (
    <div className={styles.toolbar} role="toolbar" aria-label="View">
      <button
        type="button"
        className={styles.button}
        aria-label="Library"
        aria-pressed={libraryOpen}
        title={libraryOpen ? "Hide the library" : "Show the library"}
        onClick={onLibrary}
      >
        <Icon name="sidebar" />
      </button>
      <div className={styles.views} role="group" aria-label="Playlists side by side">
        {VIEW_COUNTS.map((n) => (
          <button
            key={n}
            type="button"
            aria-label={n === 1 ? "1 playlist" : `${n} playlists`}
            aria-pressed={n === count}
            title={n === 1 ? "Show 1 playlist" : `Show ${n} playlists`}
            onClick={() => onCount(n)}
          >
            <ViewIcon count={n} />
          </button>
        ))}
      </div>
      <button
        type="button"
        className={styles.button}
        aria-label="Compact rows"
        aria-pressed={compact}
        title={compact ? "Roomier rows" : "Fit more songs"}
        onClick={() => onDensity(compact ? "comfortable" : "compact")}
      >
        <Icon name={compact ? "dense" : "rows"} />
      </button>
      {children}
    </div>
  );
}

/** A small drawing of the desk with this many playlists on it. */
function ViewIcon({ count }: { count: number }) {
  const rows = count > 3 ? 2 : 1;
  const columns = count / rows;
  const [width, height] = [(20 - (columns - 1) * 1.6) / columns, (14 - (rows - 1) * 1.6) / rows];
  return (
    <svg width="20" height="14" viewBox="0 0 20 14" fill="currentColor" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <rect
          key={i}
          x={(i % columns) * (width + 1.6)}
          y={Math.floor(i / columns) * (height + 1.6)}
          width={width}
          height={height}
          rx="1.4"
        />
      ))}
    </svg>
  );
}
