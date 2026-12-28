import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/ui/brand";
import buttons from "@/components/ui/button.module.css";
import { clientId, LOCAL_ADDRESS } from "@/lib/spotify/config";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Use your own playlists - spotmv",
  description: "How to run spotmv on your own computer with your own Spotify app, and what to know first.",
};

const REPO = "https://github.com/johnruge/spotmv";
const DASHBOARD = "https://developer.spotify.com/dashboard";
const TIERS = "https://developer.spotify.com/documentation/web-api/concepts/access-tiers";

export default function SetupPage() {
  return (
    <main className={styles.page}>
      <nav className={styles.nav} aria-label="Main">
        <Link href="/" aria-label="spotmv home">
          <Brand />
        </Link>
        <Link href="/demo">Try the demo</Link>
      </nav>

      <header className={styles.header}>
        <h1>Use it with your own playlists</h1>
        <p>
          You run spotmv on your own computer, connected to a Spotify app that belongs to you. It takes
          about ten minutes, once.
        </p>
        {clientId() && (
          <Link href="/playlists" className={buttons.primary}>
            This copy is set up. Open your playlists
          </Link>
        )}
      </header>

      <div className={styles.sheet}>
        <section>
          <h2>Why can’t I just sign in here?</h2>
          <p>
            Spotify only lets an app take sign-ins from everyone when a registered business runs it.
            Otherwise it allows the person who made the app and{" "}
            <a href={TIERS}>five people they add by hand</a>. So this site is a demo, and for real
            playlists each person runs their own copy.
          </p>
        </section>

        <section>
          <h2>What you need</h2>
          <ul className={styles.list}>
            <li>Spotify Premium. Spotify asks this of anyone who makes an app.</li>
            <li>
              <a href="https://nodejs.org">Node 24</a> and <a href="https://git-scm.com">Git</a>.
            </li>
            <li>A terminal, to paste a few commands into.</li>
          </ul>
        </section>

        <section>
          <h2>Set it up</h2>
          <ol className={styles.steps}>
            <li>
              <h3>Make a Spotify app</h3>
              <p>
                In the <a href={DASHBOARD}>Spotify dashboard</a>, choose Create app. Any name will do. Pick Web
                API, and add this redirect address exactly:
              </p>
              <pre>{LOCAL_ADDRESS}/callback</pre>
            </li>
            <li>
              <h3>Get the code</h3>
              <pre>{`git clone ${REPO}.git\ncd spotmv\nnpm ci\ncp .env.example .env`}</pre>
            </li>
            <li>
              <h3>Add your client ID</h3>
              <p>
                Copy the Client ID from your app’s settings in the dashboard, and put it in the file called{" "}
                <code>.env</code>. You don’t need the client secret, so leave that where it is.
              </p>
              <pre>SPOTIFY_CLIENT_ID=your client ID</pre>
            </li>
            <li>
              <h3>Start it and connect</h3>
              <pre>npm run mine</pre>
              <p>
                Open <b>{LOCAL_ADDRESS}</b> and connect Spotify. At first spotmv can only look. The first
                time you apply a change, Spotify asks if it may edit your playlists. Next time, this one
                command is all you need.
              </p>
            </li>
          </ol>
        </section>

        <section>
          <h2>Good to know</h2>
          <dl className={styles.notes}>
            <div>
              <dt>Try it on a small playlist first</dt>
              <dd>
                Changes are real once you apply them. History can go back to before any save from the last
                30 days, but get a feel for it on songs you don’t mind moving around.
              </dd>
            </div>
            <div>
              <dt>What going back can’t restore</dt>
              <dd>
                Songs that return to Liked Songs go to the top, and songs that were removed and added
                back get a new date added.
              </dd>
            </div>
            <div>
              <dt>Playlists with local files can’t be sorted</dt>
              <dd>Spotify can’t add those files back, so spotmv leaves them where they are.</dd>
            </div>
            <div>
              <dt>Only your own playlists</dt>
              <dd>Spotify doesn’t let spotmv change playlists that other people made.</dd>
            </div>
            <div>
              <dt>Spotify has a limit</dt>
              <dd>
                It caps how much an app can ask for, and doesn’t say how much that is. A very big library
                can reach it. spotmv then stops, and tells you when to try again.
              </dd>
            </div>
            <div>
              <dt>Getting a newer version</dt>
              <dd>
                Stop spotmv with Ctrl+C. Then run <code>git pull</code>, <code>npm ci</code> and{" "}
                <code>npm run mine</code>, one after another.
              </dd>
            </div>
            <div>
              <dt>What’s kept on your computer</dt>
              <dd>
                Your sign-in and history, both encrypted. Disconnecting deletes them. Nothing is sent
                anywhere except to Spotify.
              </dd>
            </div>
            <div>
              <dt>Signing in again</dt>
              <dd>Spotify ends every sign-in after six months, so you’ll be asked to connect again.</dd>
            </div>
          </dl>
        </section>

        <section>
          <h2>If something goes wrong</h2>
          <dl className={styles.notes}>
            <div>
              <dt>Spotify says the redirect URI is invalid</dt>
              <dd>
                The address in the dashboard has to match step 1 exactly, with <code>127.0.0.1</code> and not{" "}
                <code>localhost</code>.
              </dd>
            </div>
            <div>
              <dt>Spotify didn’t allow that</dt>
              <dd>Check that the account that made the app has Premium. Anyone else has to be added to it.</dd>
            </div>
            <div>
              <dt>Something else</dt>
              <dd>
                <a href={`${REPO}/issues`}>Open an issue</a>. Leave your client ID and playlists out of it.
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </main>
  );
}
