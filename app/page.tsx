import Link from "next/link";
import { Flight } from "@/components/landing/flight";
import { Brand } from "@/components/ui/brand";
import buttons from "@/components/ui/button.module.css";
import { clientId } from "@/lib/spotify/config";
import styles from "./page.module.css";

const REPO = "https://github.com/johnruge/spotmv";

export default function Home() {
  // Only true in a copy that someone runs with their own Spotify app.
  const isMine = clientId() !== null;
  return (
    <main className={styles.page}>
      <nav className={styles.nav} aria-label="Main">
        <Brand />
        <div>
          <Link href="/setup">Set it up</Link>
          <a href={REPO}>GitHub</a>
        </div>
      </nav>

      <section className={styles.hero}>
        <h1>Move a whole artist in one drag</h1>
        <p>
          spotmv opens your Spotify playlists side by side. Search for an artist, drop them on a
          playlist, and every one of their songs goes along.
        </p>
        {isMine ? (
          <>
            <Link href="/playlists" className={`${buttons.primary} ${styles.cta}`}>
              Open your playlists
            </Link>
            <small>
              Or <Link href="/demo">try the demo</Link>, with made-up playlists.
            </small>
          </>
        ) : (
          <>
            <Link href="/demo" className={`${buttons.primary} ${styles.cta}`}>
              Try the demo
            </Link>
            <small>No account needed. The playlists in it are made up.</small>
          </>
        )}
      </section>

      <Flight />

      <div className={styles.sheet}>
        <section className={styles.story}>
          <h2>Bulk edits, without the worry</h2>
          <dl>
            <div>
              <dt>See it before it happens</dt>
              <dd>
                Changes wait at the bottom of the screen while you keep going. The review shows every playlist that will
                change, with its count before and after. Nothing is written until you apply it.
              </dd>
            </div>
            <div>
              <dt>No song gets lost in a move</dt>
              <dd>
                Songs are added to the new playlist before they leave the old one. If the connection
                drops halfway, some may be in both, and one button puts them back.
              </dd>
            </div>
            <div>
              <dt>Put it all back</dt>
              <dd>
                A backup is taken before every save, so one click undoes it and each song returns to its
                old spot. Liked Songs go to the top, because Spotify keeps those newest first.
              </dd>
            </div>
          </dl>
        </section>

        <section className={styles.built}>
          <div>
            <h2>How it’s built</h2>
            <p>
              TypeScript throughout, with Next.js and React. The dragging, the animation and the
              artwork are written from scratch, with no component library.
            </p>
            <p>
              Every edit is planned by plain functions that never touch the network, so what you
              preview is exactly what gets sent. The demo runs those same functions against an in-memory
              stand-in for Spotify that enforces its limits and can fail on purpose.
            </p>
            <p>
              <a href={REPO}>Read the code</a> or <a href={`${REPO}/blob/main/docs/PLAN.md`}>the plan</a>.
            </p>
          </div>
          <div>
            <h2>Your own playlists</h2>
            <p>
              Spotify only opens an app to everyone when a registered business runs it, so this site
              is a demo. To edit your own playlists, you run it on your own computer with your own Spotify
              app. <Link href="/setup">Here’s how</Link>.
            </p>
          </div>
        </section>

        <footer className={styles.footer}>
          spotmv is an independent project. It isn’t made by or affiliated with
          Spotify, or with the artists in the demo. Their song titles come from{" "}
          <a href="https://musicbrainz.org">MusicBrainz</a>, and the covers are drawings.
        </footer>
      </div>
    </main>
  );
}
