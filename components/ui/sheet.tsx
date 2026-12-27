import { useEffect, useRef, type ReactNode } from "react";
import styles from "./sheet.module.css";

/** A dialog that keeps focus inside until it's closed. Without `onClose`, it can't be dismissed. */
export function Sheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: (() => void) | null;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);
  useEffect(() => {
    const element = dialog.current!;
    const opener = document.activeElement;
    element.showModal();
    element.querySelector<HTMLElement>("[data-first-focus]")?.focus();
    return () => {
      element.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className={styles.sheet}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
      onKeyDown={(event) => {
        // The browser lets a second Escape through even when the first was refused.
        if (event.key === "Escape" && !onClose) event.preventDefault();
      }}
      onPointerDown={(event) => {
        pressedOutside.current = event.target === dialog.current;
      }}
      onClick={(event) => {
        // Closing on the press would let a tap's click reach whatever is behind.
        if (pressedOutside.current && event.target === dialog.current) onClose?.();
      }}
    >
      <div className={styles.body}>{children}</div>
    </dialog>
  );
}
