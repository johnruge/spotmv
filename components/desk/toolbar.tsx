import { Icon } from "@/components/ui/icons";
import { VIEW_COUNTS } from "./layouts";
import styles from "./toolbar.module.css";

export type Density = "comfortable" | "compact";

/** How many playlists to show, and how tightly. */
export function Toolbar({
  count,
  density,
  onCount,
  onDensity,
}: {
  count: number;
  density: Density;
  onCount(count: number): void;
  onDensity(density: Density): void;
}) {
  const compact = density === "compact";
  return (
    <div className={styles.toolbar} role="group" aria-label="View">
      <button
        type="button"
        aria-label="Compact rows"
        aria-pressed={compact}
        title={compact ? "Roomier rows" : "Fit more songs"}
        onClick={() => onDensity(compact ? "comfortable" : "compact")}
      >
        <Icon name="dense" />
      </button>
      <span className={styles.divider} />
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
