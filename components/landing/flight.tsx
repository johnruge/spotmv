import { Cover, Mosaic } from "@/components/ui/cover";
import styles from "./flight.module.css";

const STAYING = [
  ["Nights", "Frank Ocean", "Blonde"],
  ["Karma Police", "Radiohead", "OK Computer"],
  ["Digital Love", "Daft Punk", "Discovery"],
] as const;

const NEARBY = [
  ["Nude", "Radiohead", "In Rainbows"],
  ["CHIHIRO", "Billie Eilish", "Hit Me Hard and Soft"],
  ["Hold Up", "Beyoncé", "Lemonade"],
  ["Eventually", "Tame Impala", "Currents"],
] as const;

const MOVING = [
  ["Kill Bill", "SZA", "SOS"],
  ["Love Galore", "SZA", "Ctrl"],
  ["Good Days", "SZA", "SOS"],
] as const;

type Song = (typeof STAYING | typeof NEARBY | typeof MOVING)[number];

/** A picture of the app at work: one artist's songs leave a playlist and swim to another. */
export function Flight() {
  return (
    <div className={styles.stage} aria-hidden="true">
      <div className={styles.scene}>
        <div className={styles.list}>
          <Heading name="Road trip" albums={["Blonde", "SOS", "OK Computer", "Discovery"]} />
          {STAYING.map((song, i) => (
            <div key={song[0]}>
              <Row song={song} />
              <div className={styles.gap}>{MOVING[i] && <Row song={MOVING[i]} />}</div>
            </div>
          ))}
        </div>
        <div className={`${styles.list} ${styles.destination}`}>
          <Heading name="Only SZA" albums={["SOS"]} />
          {MOVING.map((song) => (
            <div key={song[0]} className={styles.arrival}>
              <Row song={song} />
            </div>
          ))}
        </div>
        <div className={`${styles.list} ${styles.nearby}`}>
          <Heading name="Slow Sunday" albums={["In Rainbows", "Hit Me Hard and Soft", "Lemonade", "Currents"]} />
          {NEARBY.map((song) => (
            <Row key={song[0]} song={song} />
          ))}
        </div>
        <div className={styles.swarm}>
          {MOVING.map((song, i) => (
            <div key={song[0]} className={styles.fish}>
              <Row song={song} />
              {i === 0 && <Pointer />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The hand doing the dragging. */
function Pointer() {
  return (
    <svg className={styles.pointer} width="26" height="26" viewBox="0 0 24 24">
      <path d="M5 3.5 19 11l-6.2 1.9L9.6 19Z" fill="#16181a" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function Heading({ name, albums }: { name: string; albums: readonly string[] }) {
  return (
    <div className={styles.heading}>
      <Mosaic albums={albums} />
      <b>{name}</b>
    </div>
  );
}

function Row({ song: [title, artist, album] }: { song: Song }) {
  return (
    <div className={styles.row}>
      <Cover album={album} />
      <span>
        <b>{title}</b>
        <small>{artist}</small>
      </span>
    </div>
  );
}
