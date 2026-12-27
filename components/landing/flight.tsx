import { Cover, Mosaic } from "@/components/ui/cover";
import styles from "./flight.module.css";

const STAYING = [
  ["Borrowed Harbor", "Paper Lanterns Club", "Small Hours Lending Library"],
  ["Copper Parade", "Velvet Almanac", "Moon Tables"],
  ["Salted Weather", "Kestrel Avenue", "Corner Shop Sunrise"],
] as const;

const MOVING = [
  ["Quiet Satellite", "Odalys Wren", "The Long Exhale"],
  ["Midnight Telephone", "Odalys Wren", "Tidewater"],
  ["Copper Highway", "Odalys Wren", "Rooms I Kept"],
] as const;

type Song = (typeof STAYING | typeof MOVING)[number];

/** A picture of the app at work: one artist's songs leave a playlist and swim to another. */
export function Flight() {
  return (
    <div className={styles.scene} aria-hidden="true">
      <div className={styles.list}>
        <Heading name="Road trip" albums={["Small Hours Lending Library", "The Long Exhale", "Moon Tables", "Tidewater"]} />
        {STAYING.map((song, i) => (
          <div key={song[0]}>
            <Row song={song} />
            <div className={styles.gap}>{MOVING[i] && <Row song={MOVING[i]} />}</div>
          </div>
        ))}
      </div>
      <div className={`${styles.list} ${styles.destination}`}>
        <Heading name="Only Odalys" albums={["Rooms I Kept", "Tidewater", "The Long Exhale", "Lights for the Walk Home"]} />
        {MOVING.map((song) => (
          <div key={song[0]} className={styles.arrival}>
            <Row song={song} />
          </div>
        ))}
      </div>
      <div className={styles.swarm}>
        {MOVING.map((song) => (
          <div key={song[0]} className={styles.fish}>
            <Row song={song} />
          </div>
        ))}
      </div>
    </div>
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
