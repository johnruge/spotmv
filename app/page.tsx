import Link from "next/link";

export default function Home() {
  return (
    <main>
      <h1>spotmv</h1>
      <p>Move songs between your Spotify playlists. The web app is being built.</p>
      <p>
        <Link href="/demo">Look around the demo</Link>, filled with invented playlists.
      </p>
    </main>
  );
}
