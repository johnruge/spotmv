import { Cover, Mosaic } from "@/components/ui/cover";
import styles from "./flight.module.css";

const STAYING = [
  ["Borrowed Harbor", "Paper Lanterns Club", "Small Hours Lending Library"],
  ["Copper Parade", "Velvet Almanac", "Moon Tables"],
  ["Salted Weather", "Kestrel Avenue", "Corner Shop Sunrise"],
] as const;

const NEARBY = [
  ["Slow Harbor", "Juniper Static", "Weather for Two"],
  ["Paper Weather", "The Night Ferries", "Last Boat Home"],
  ["Golden Telephone", "Marigold Exit", "Postcards"],
  ["Second Orchard", "Kestrel Avenue", "Corner Shop Sunrise"],
] as const;

const MOVING = [
  ["Quiet Satellite", "Odalys Wren", "The Long Exhale"],
  ["Midnight Telephone", "Odalys Wren", "Tidewater"],
  ["Copper Highway", "Odalys Wren", "Rooms I Kept"],
] as const;

type Song = (typeof STAYING | typeof NEARBY | typeof MOVING)[number];

/** A picture of the app at work: one artist's songs leave a playlist and swim to another. */
export function Flight() {
  return (
    <div className={styles.stage} aria-hidden="true">
      <div className={styles.scene}>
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
        <div className={`${styles.list} ${styles.nearby}`}>
          <Heading name="Slow Sunday" albums={["Weather for Two", "Last Boat Home", "Postcards", "Corner Shop Sunrise"]} />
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
