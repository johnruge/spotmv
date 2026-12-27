import { useMemo } from "react";
import buttons from "@/components/ui/button.module.css";
import { albumsOf, Mosaic } from "@/components/ui/cover";
import { Icon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { LIKED_SONGS, type MusicError } from "@/lib/music/service";
import { changedLists, type Lists, type Step } from "@/lib/music/staging";
import styles from "./review.module.css";
import type { DeskState } from "./use-desk";
import { describe, songs } from "./words";

/** Shows exactly what will change, then how saving goes and what to do if it stops. */
export function Review({ desk, saved, onClose }: { desk: DeskState; saved: Lists; onClose(): void }) {
  const { run, changes, dismissProblem } = desk;

  if (run.status === "working") {
    return (
      <Sheet key="working" label={run.undoing ? "Undoing" : "Saving"} onClose={null}>
        <div className={styles.moment} aria-live="polite">
          <h2>{run.undoing ? "Putting everything back" : "Saving your changes"}</h2>
          <progress
            aria-label="Progress"
            value={run.total === 0 ? undefined : run.done}
            max={run.total === 0 ? undefined : run.total}
          />
          <p>Keep this page open until it’s done.</p>
        </div>
      </Sheet>
    );
  }
  if (run.status === "stopped") return <Stopped desk={desk} run={run} />;
  if (run.status === "outdated") {
    const close = () => {
      dismissProblem();
      if (changes.length === 0) onClose();
    };
    return (
      <Sheet key="outdated" label="Playlists changed" onClose={close}>
        <div className={styles.moment}>
          <h2>Something changed since you looked</h2>
          <p>
            {run.names.join(" and ")} {run.names.length === 1 ? "was" : "were"} edited somewhere else, so
            nothing was written. The latest version is loaded now.
          </p>
          <button type="button" className={buttons.primary} onClick={close}>
            {changes.length > 0 ? "Review again" : "Got it"}
          </button>
        </div>
      </Sheet>
    );
  }
  return <Changes desk={desk} saved={saved} onClose={onClose} />;
}

function Changes({ desk, saved, onClose }: { desk: DeskState; saved: Lists; onClose(): void }) {
  const { projection, nameOf, unstage, save } = desk;
  const { steps, lists } = projection;
  const changed = useMemo(() => changedLists(saved, lists), [saved, lists]);
  const nothing = steps.every(({ plan }) => plan.writes.length === 0);

  return (
    <Sheet key="changes" label="Review your changes" onClose={onClose}>
      <header className={styles.header}>
        <h2>Review your changes</h2>
        <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>

      <div className={styles.content}>
        <ol className={styles.steps}>
          {steps.map((step) => (
            <li key={step.change.id}>
              <span>
                {describe(step, nameOf)}
                {noteOn(step, nameOf).map((note) => (
                  <small key={note}>{note}</small>
                ))}
              </span>
              <button
                type="button"
                className={styles.close}
                aria-label={`Leave out: ${describe(step, nameOf)}`}
                onClick={() => {
                  unstage(step.change.id);
                  if (steps.length === 1) onClose();
                }}
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ol>

        {changed.length > 0 && (
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Playlist</th>
                <th scope="col">Now</th>
                <th scope="col">After</th>
              </tr>
            </thead>
            <tbody>
              {changed.map(({ listId, before, after }) => (
                <tr key={listId}>
                  <th scope="row">
                    <Mosaic
                      albums={albumsOf(lists.get(listId)!.items)}
                      liked={listId === LIKED_SONGS}
                      className={styles.art}
                    />
                    <span>{nameOf(listId)}</span>
                  </th>
                  <td>{before}</td>
                  <td data-change={after > before ? "more" : after < before ? "less" : undefined}>
                    {after === before ? "New order" : after}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <footer className={styles.footer}>
        <p>A backup is kept, so you can undo this.</p>
        <button
          type="button"
          className={buttons.primary}
          disabled={nothing}
          onClick={() => {
            onClose();
            void save();
          }}
        >
          Apply changes
        </button>
      </footer>
    </Sheet>
  );
}

function Stopped({ desk, run }: { desk: DeskState; run: Extract<DeskState["run"], { status: "stopped" }> }) {
  const { undoing, backup, error } = run;
  const { recover, dismissProblem, projection } = desk;
  // Only these add every song before removing any. Sorting takes a playlist apart first.
  const nothingLost =
    !undoing && projection.steps.every(({ change: { kind } }) => kind !== "sort" && kind !== "dedupe");
  return (
    <Sheet key="stopped" label="Stopped partway" onClose={null}>
      <div className={styles.moment} role="alert">
        <span className={styles.alert}>
          <Icon name="alert" size={26} />
        </span>
        <h2>{backup ? "It stopped partway" : "It couldn’t start"}</h2>
        <p>
          {reason(error)}{" "}
          {!backup
            ? "Nothing was changed."
            : nothingLost
              ? "No songs were lost: each one is added to its new place before it leaves the old one, so a few may be in both."
              : "Some songs may be missing or out of order for now. The backup has every one of them."}
        </p>
        <div className={styles.choices}>
          {backup ? (
            <>
              <button type="button" className={buttons.quiet} onClick={dismissProblem}>
                Leave it as it is
              </button>
              <button type="button" className={buttons.primary} onClick={() => void recover()}>
                {undoing ? "Try again" : "Put everything back"}
              </button>
            </>
          ) : (
            <button type="button" className={buttons.primary} onClick={dismissProblem}>
              OK
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}

function reason({ code }: MusicError): string {
  switch (code) {
    case "quota_exceeded":
      return "Spotify’s limit for this app has been reached. Try again tomorrow.";
    case "forbidden":
      return "Spotify didn’t allow one of the changes.";
    case "not_found":
      return "One of the playlists is gone.";
    default:
      return "The connection dropped.";
  }
}

/** Things about a change that could come as a surprise. */
function noteOn({ change, alreadyThere }: Step, nameOf: (id: string) => string): string[] {
  const notes: string[] = [];
  if (alreadyThere > 0 && "to" in change) {
    notes.push(
      `${songs(alreadyThere)} already in ${nameOf(change.to)}, so ${alreadyThere === 1 ? "it isn’t" : "they aren’t"} added twice.`,
    );
  }
  if (change.kind === "dedupe") {
    notes.push("The copy that stays gets today as its date added.");
  }
  return notes;
}
