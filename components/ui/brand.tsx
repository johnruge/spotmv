import styles from "./brand.module.css";

/** Three songs, one of them on its way out. */
export function Brand() {
  return (
    <span className={styles.brand}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true">
        <path d="M3 5.5h11M3 18.5h11" stroke="currentColor" />
        <path className={styles.moving} d="M10 12h11" />
      </svg>
      spotmv
    </span>
  );
}
