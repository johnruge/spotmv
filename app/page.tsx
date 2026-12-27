import Link from "next/link";
import { Preview } from "@/components/landing/preview";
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
        <h1>
          Move every song by an <em>artist</em> in one drag
        </h1>
        <p>
          spotmv opens your Spotify playlists side by side. Drag an artist from one to another and
          all their songs go along.
        </p>
        {isMine ? (
          <>
            <Link href="/playlists" className={`${buttons.primary} ${styles.cta}`}>
              Open your playlists
            </Link>
            <small>
              Or <Link href="/demo">try the demo</Link>, with mock playlists.
            </small>
          </>
        ) : (
          <>
            <Link href="/demo" className={`${buttons.primary} ${styles.cta}`}>
              Try the demo
            </Link>
            <small>Uses mock playlists.</small>
          </>
        )}
      </section>

      <Preview />

      <div className={styles.sheet}>
        <section className={styles.story}>
          <h2>Bulk edits, without the worry</h2>
          <dl>
            <div>
              <dt>See it before it happens</dt>
              <dd>
                Changes wait at the bottom of the screen while you keep going. The review shows every playlist that will
                change, with its song count before and after. Nothing is saved until you apply it.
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
                old spot. Songs put back in Liked Songs go to the top, because Spotify keeps those newest first.
              </dd>
            </div>
          </dl>
        </section>

        <section className={styles.built}>
          <div>
            <h2>How it’s built</h2>
            <p>
              TypeScript and React throughout, with Next.js. The drag animations and the artwork are
              written from scratch, with no component library.
            </p>
            <p>
              Every edit is planned by plain functions that never touch the network, so what you
              preview is exactly what gets sent.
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
