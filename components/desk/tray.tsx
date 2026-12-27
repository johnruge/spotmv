import buttons from "@/components/ui/button.module.css";
import { albumsOf, Mosaic } from "@/components/ui/cover";
import { Icon } from "@/components/ui/icons";
import { LIKED_SONGS } from "@/lib/music/service";
import type { Lists, Step } from "@/lib/music/staging";
import styles from "./tray.module.css";
import { changesCount, describe, describeBriefly } from "./words";

/** The changes that are waiting on the left, and what to do about them in the middle. */
export function Tray({
  steps,
  lists,
  nameOf,
  canUndoSave,
  suggestion,
  onSuggestion,
  onTakeBack,
  onDiscard,
  onReview,
  onUndoSave,
}: {
  steps: readonly Step[];
  lists: Lists;
  nameOf: (id: string) => string;
  canUndoSave: boolean;
  suggestion: string | null;
  onSuggestion(): void;
  onTakeBack(): void;
  onDiscard(): void;
  onReview(): void;
  onUndoSave(): void;
}) {
  const last = steps.at(-1);
  if (!last) {
    return (
      <>
        {!canUndoSave && (
          <p className={styles.hint}>
            {suggestion ? (
              <>
                Drag an artist to another playlist, or search for{" "}
                <button type="button" onClick={onSuggestion}>
                  {suggestion}
                </button>{" "}
                to gather every song.
              </>
            ) : (
              "Drag songs around, or sort a playlist. Nothing is saved until you apply it."
            )}
          </p>
        )}
        {canUndoSave && (
          <div className={styles.actions}>
            <button type="button" className={buttons.quiet} data-guide="undo" onClick={onUndoSave}>
              <Icon name="undo" size={16} />
              Undo last save
            </button>
          </div>
        )}
      </>
    );
  }
  const { change } = last;
  const listId = "to" in change ? change.to : change.listId;
  return (
    <>
      <div key={steps.length} className={styles.latest}>
        <Mosaic albums={albumsOf(lists.get(listId)?.items ?? [])} liked={listId === LIKED_SONGS} />
        <p>
          <b title={describe(last, nameOf)}>{describeBriefly(last, nameOf)}</b>
          <small>
            {steps.length > 1 && `and ${steps.length - 1} more. `}
            Not saved yet
          </small>
        </p>
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.icon} aria-label="Take back the last change" title="Take back the last change" onClick={onTakeBack}>
          <Icon name="undo" />
        </button>
        <button type="button" className={buttons.primary} data-guide="review" onClick={onReview}>
          Review {changesCount(steps.length)}
        </button>
        <button type="button" className={styles.discard} onClick={onDiscard}>
          Discard
        </button>
      </div>
    </>
  );
}
