import { useMemo } from "react";
import { Icon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { statsOf } from "@/lib/music/insight";
import type { TrackList } from "@/lib/music/plan";
import styles from "./insight.module.css";
import review from "./review.module.css";
import { formatLength, formatTime, songs } from "./words";

/** What a playlist is made of: how long, who by, and from when. */
export function Stats({ name, list, onClose }: { name: string; list: TrackList; onClose(): void }) {
  const stats = useMemo(() => statsOf(list), [list]);
  return (
    <Sheet label={`Stats for ${name}`} onClose={onClose}>
      <header className={review.header}>
        <h2>{name}</h2>
        <button type="button" className={review.close} aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      <div className={review.content}>
        <p className={styles.note}>
          {stats
            ? `${songs(stats.songs)}, ${formatLength(stats.lengthMs)}. The average song is ${formatTime(stats.lengthMs / stats.songs)}.`
            : "There are no songs in here to count."}
          {stats && stats.songs < list.items.length && " Repeats and podcasts aren’t counted."}
        </p>
        {stats && stats.artists.length > 0 && (
          <Bars title="Top artists" rows={stats.artists.map((artist) => [artist.name, artist.songs])} />
        )}
        {stats && stats.decades.length > 0 && (
          <Bars title="Released in" rows={stats.decades.map(({ decade, songs }) => [`${decade}s`, songs])} />
        )}
      </div>
    </Sheet>
  );
}

function Bars({ title, rows }: { title: string; rows: readonly (readonly [string, number])[] }) {
  const most = Math.max(...rows.map(([, count]) => count));
  return (
    <section className={styles.bars}>
      <h3>{title}</h3>
      <dl>
        {rows.map(([label, count]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <span style={{ width: `${(count / most) * 100}%` }} />
              {count}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
