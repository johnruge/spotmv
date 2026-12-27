import { useId, useRef, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import styles from "./popover.module.css";

/** A button that opens a small menu. The browser closes it on Escape or a click elsewhere. */
export function Popover({
  label,
  icon,
  className,
  children,
}: {
  label: string;
  icon: IconName;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  function place() {
    if (!button.current || !menu.current) return;
    const { right, bottom, top } = button.current.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = menu.current;
    const below = bottom + 6 + height <= window.innerHeight - 8;
    menu.current.style.left = `${Math.max(8, right - width)}px`;
    menu.current.style.top = `${Math.max(8, below ? bottom + 6 : top - 6 - height)}px`;
  }

  return (
    <>
      <button ref={button} type="button" className={className} aria-label={label} popoverTarget={id}>
        <Icon name={icon} />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        className={styles.menu}
        onToggle={place}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("button")) menu.current?.hidePopover();
        }}
      >
        {children}
      </div>
    </>
  );
}
