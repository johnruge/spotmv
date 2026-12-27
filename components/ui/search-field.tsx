import type { InputHTMLAttributes, ReactNode, Ref } from "react";
import { Icon } from "./icons";
import styles from "./search-field.module.css";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "type"> {
  readonly label: string;
  readonly value: string;
  readonly className?: string;
  readonly inputRef?: Ref<HTMLInputElement>;
  /** Focus this first when it's in a Sheet. */
  readonly "data-first-focus"?: boolean;
  /** Shown at the end of the field. */
  readonly children?: ReactNode;
  onChange(value: string): void;
}

export function SearchField({ label, className = "", inputRef, children, onChange, ...input }: Props) {
  return (
    <div className={`${styles.field} ${className}`}>
      <Icon name="search" size={16} />
      <input
        {...input}
        ref={inputRef}
        type="search"
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
      />
      {children}
    </div>
  );
}
