/**
 * Real playlists only work in a copy running on your own computer, with your
 * own Spotify app. The website has no client id, and is refused even if it did.
 */
export function clientId(): string | null {
  if (process.env.VERCEL) return null;
  // The command-line version used the second name, so its .env file still works.
  return process.env.SPOTIFY_CLIENT_ID || process.env.SPOTIPY_CLIENT_ID || null;
}

/** Where `npm run mine` serves it. Shown in the set-up guide, for people to type. */
export const LOCAL_ADDRESS = "http://127.0.0.1:8888";

/**
 * The address of this copy, or null if it was reached by any other name. Another
 * site can point its own domain at 127.0.0.1, and this keeps such requests out.
 */
export function localOrigin(headers: Headers): string | null {
  const host = headers.get("host") ?? "";
  return /^127\.0\.0\.1(:\d{1,5})?$/.test(host) ? `http://${host}` : null;
}
