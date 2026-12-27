import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { reason } from "@/components/desk/words";
import { Brand } from "@/components/ui/brand";
import buttons from "@/components/ui/button.module.css";
import { clientId, localOrigin } from "@/lib/spotify/config";
import { canEdit, connectionFor } from "@/lib/spotify/connection";
import { SESSION_COOKIE } from "@/lib/spotify/routes";
import { MusicError, type MusicErrorCode } from "@/lib/music/service";
import { Playlists } from "./playlists";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Your playlists - spotmv" };

const PROBLEMS: readonly MusicErrorCode[] = ["signed_out", "forbidden", "quota_exceeded", "unavailable"];

/** Your own Spotify. Only in a copy that runs on your computer. */
export default async function PlaylistsPage({ searchParams }: PageProps<"/playlists">) {
  if (!clientId()) redirect("/setup");
  const host = (await headers()).get("host") ?? "";
  // Spotify only sends people back to the number, not the name.
  if (/^localhost(:\d+)?$/.test(host)) redirect(`http://${host.replace("localhost", "127.0.0.1")}/playlists`);
  if (!localOrigin(await headers())) notFound();
  const { problem, agreed } = await searchParams;
  if (connectionFor((await cookies()).get(SESSION_COOKIE)?.value)) {
    return <Playlists canEdit={canEdit()} agreedTo={typeof agreed === "string" ? agreed : null} />;
  }

  const code = PROBLEMS.find((known) => known === problem);
  return (
    <main className={styles.page}>
      <Link href="/" className={styles.home} aria-label="spotmv home">
        <Brand />
      </Link>
      <h1>Connect your Spotify</h1>
      <p>
        Your sign-in is encrypted and stays on this computer. spotmv can only
        look at your playlists until you apply a change. Then Spotify asks if it may edit them.
      </p>
      {code && (
        <p role="alert" className={styles.problem}>
          {reason(new MusicError(code, ""))}
        </p>
      )}
      {problem === "too_often" && (
        <p role="alert" className={styles.problem}>
          That’s a lot of tries. Wait a minute, then connect again.
        </p>
      )}
      <a href="/connect" className={buttons.primary}>
        Connect Spotify
      </a>
      <Link href="/setup" className={styles.help}>
        Set-up help
      </Link>
    </main>
  );
}
