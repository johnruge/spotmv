import styles from "./brand.module.css";
import { Icon } from "./icons";

export function Brand() {
  return (
    <span className={styles.brand}>
      <span className={styles.mark} aria-hidden="true">
        <Icon name="arrow" size={16} strokeWidth="2.6" />
      </span>
      spotmv
    </span>
  );
}
