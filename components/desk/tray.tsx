import buttons from "@/components/ui/button.module.css";
import { Icon } from "@/components/ui/icons";
import type { Step } from "@/lib/music/staging";
import styles from "./tray.module.css";
import { describe } from "./words";

/** The changes that are waiting, and the way to saving them. */
export function Tray({
  steps,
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
      <div className={styles.tray} data-empty>
        <p className={styles.hint}>
          {suggestion ? (
            <>
              Try it: search for{" "}
              <button type="button" className={styles.suggestion} onClick={onSuggestion}>
                {suggestion}
              </button>
              , then drag the artist onto a playlist
            </>
          ) : (
            "Drag songs between playlists. Nothing is saved until you apply it."
          )}
        </p>
        {canUndoSave && (
          <button type="button" className={buttons.quiet} onClick={onUndoSave}>
            <Icon name="undo" size={16} />
            Undo last save
          </button>
        )}
      </div>
    );
  }
  return (
    <div className={styles.tray}>
      <span key={steps.length} className={styles.count} aria-hidden="true">
        {steps.length}
      </span>
      <p className={styles.text}>
        <b>{describe(last, nameOf)}</b>
        <small>
          {steps.length > 1 && `and ${steps.length - 1} more. `}
          Nothing is saved until you apply it.
        </small>
      </p>
      <button type="button" className={styles.icon} aria-label="Take back the last change" title="Take back the last change" onClick={onTakeBack}>
        <Icon name="undo" />
      </button>
      <button type="button" className={`${buttons.quiet} ${styles.discard}`} onClick={onDiscard}>
        Discard
      </button>
      <button type="button" className={buttons.primary} onClick={onReview}>
        Review
      </button>
    </div>
  );
}
