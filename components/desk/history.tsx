import { useMemo, useState } from "react";
import buttons from "@/components/ui/button.module.css";
import { Icon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { planReturn, type Save } from "@/lib/music/history";
import type { Lists } from "@/lib/music/staging";
import styles from "./history.module.css";
import review from "./review.module.css";
import { formatMoment, sameCount } from "./words";

/** Every save, newest first, and a way back to before any of them. */
export function History({
  saves,
  lists,
  waiting,
  stale,
  onGoBack,
  onClose,
}: {
  saves: readonly Save[];
  lists: Lists;
  /** Whether changes are waiting, which going back would make no sense of. */
  waiting: boolean;
  /** Whether the playlists couldn't be read again, so going back can't be worked out. */
  stale: boolean;
  onGoBack(save: Save): void;
  onClose(): void;
}) {
  const [picked, setPicked] = useState<Save | null>(null);
  return (
    <Sheet key={picked?.id ?? "all"} label={picked ? "Go back" : "History"} onClose={onClose}>
      <header className={review.header}>
        <h2>{picked ? `Go back to before ${formatMoment(picked.at)}` : "History"}</h2>
        <button type="button" className={review.close} aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      {picked ? (
        <Confirm saves={saves} save={picked} lists={lists} onCancel={() => setPicked(null)} onGoBack={onGoBack} />
      ) : saves.length === 0 ? (
        <p className={styles.empty}>Each time you apply changes, it’s kept here for 30 days so you can go back.</p>
      ) : (
        <div className={review.content}>
          {stale && <p className={styles.note}>Your playlists couldn’t be read again. Reload the page before going back.</p>}
          {waiting && <p className={styles.note}>Apply or discard your waiting changes before going back.</p>}
          <ol className={styles.saves}>
            {saves.map((save) => (
              <li key={save.id}>
                <div>
                  <time dateTime={save.at}>{formatMoment(save.at)}</time>
                  {save.what.slice(0, 3).map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                  {save.what.length > 3 && <p>and {save.what.length - 3} more</p>}
                  {save.lists.some(({ after }) => !after) && <small>This one may not have finished.</small>}
                </div>
                <button
                  type="button"
                  className={buttons.quiet}
                  disabled={waiting || stale}
                  aria-label={`Go back to before: ${save.what[0] ?? "this save"}`}
                  onClick={() => setPicked(save)}
                >
                  Go back
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Sheet>
  );
}

function Confirm({
  saves,
  save,
  lists,
  onCancel,
  onGoBack,
}: {
  saves: readonly Save[];
  save: Save;
  lists: Lists;
  onCancel(): void;
  onGoBack(save: Save): void;
}) {
  const { changed, left } = useMemo(() => planReturn(saves, save.id, lists), [saves, save, lists]);
  return (
    <>
      <div className={review.content}>
        {save.what[0] && (
          <p className={styles.note}>
            Undoes “{save.what[0]}”{save.what.length > 1 && ` and ${save.what.length - 1} more`}
            {saves.some(({ at }) => at > save.at) && ", and every save after it"}.
          </p>
        )}
        {changed.length > 0 ? (
          <table className={review.table}>
            <thead>
              <tr>
                <th scope="col">Playlist</th>
                <th scope="col">Now</th>
                <th scope="col">After</th>
              </tr>
            </thead>
            <tbody>
              {changed.map(({ name, now, then }) => (
                <tr key={now.id}>
                  <th scope="row">{name}</th>
                  <td>{now.items.length}</td>
                  <td>{now.items.length === then.items.length ? sameCount(now, then) : then.items.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className={styles.note}>Everything is already as it was then.</p>
        )}
        {left.map(({ name, why }) => (
          <p key={name} className={styles.note}>
            {why === "gone"
              ? `${name} is gone, so it can’t be put back.`
              : `${name} stays as it is. Its local files or songs no longer on Spotify have changed, and those can’t be added back.`}
          </p>
        ))}
      </div>
      <footer className={review.footer}>
        <p>Any other edits to these playlists since then go too. You can come back from this as well.</p>
        <div className={styles.choices}>
          <button type="button" className={buttons.quiet} onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className={buttons.primary} disabled={changed.length === 0} onClick={() => onGoBack(save)}>
            Go back
          </button>
        </div>
      </footer>
    </>
  );
}
