import { createHash, randomBytes } from "node:crypto";
import { MusicError } from "@/lib/music/service";

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const LOOK = ["playlist-read-private", "playlist-read-collaborative", "user-library-read"];
const EDIT = ["playlist-modify-public", "playlist-modify-private", "user-library-modify"];

export interface Tokens {
  readonly accessToken: string;
  readonly refreshToken: string;
  /** In milliseconds since 1970. */
  readonly expiresAt: number;
  /** Whether Spotify lets us change playlists, or only look at them. */
  readonly canEdit: boolean;
}

export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Where to send the browser to sign in, to look at playlists or to change them too. PKCE proves it's us, so there is no secret to keep. */
export function signInUrl(
  clientId: string,
  redirectUri: string,
  state: string,
  verifier: string,
  toEdit: boolean,
): string {
  const query = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    scope: [...LOOK, ...(toEdit ? EDIT : [])].join(" "),
    state,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });
  return `https://accounts.spotify.com/authorize?${query}`;
}

export function exchangeCode(
  clientId: string,
  redirectUri: string,
  code: string,
  verifier: string,
): Promise<Tokens> {
  return requestTokens({
    grant_type: "authorization_code",
    client_id: clientId,
    redirect_uri: redirectUri,
    code,
    code_verifier: verifier,
  });
}

export function refreshTokens(clientId: string, { refreshToken, canEdit }: Tokens): Promise<Tokens> {
  return requestTokens({ grant_type: "refresh_token", client_id: clientId, refresh_token: refreshToken }, canEdit);
}

async function requestTokens(form: Record<string, string>, couldEdit = false): Promise<Tokens> {
  let response: Response;
  let body: Record<string, unknown>;
  try {
    response = await fetch(TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams(form),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    body = await response.json();
  } catch {
    throw new MusicError("unavailable", "Couldn't reach Spotify to sign in");
  }
  // Only this means the sign-in is over. Anything else may work again later.
  if (body.error === "invalid_grant") throw new MusicError("signed_out", "The sign-in has ended");
  // Spotify leaves the refresh token out when the old one stays valid.
  const refreshToken = body.refresh_token ?? form.refresh_token;
  if (!response.ok || typeof body.access_token !== "string" || typeof refreshToken !== "string") {
    throw new MusicError("unavailable", "Spotify refused the sign-in request");
  }
  // A refresh may leave this out when nothing changed.
  const granted = typeof body.scope === "string" ? body.scope.split(" ") : null;
  return {
    accessToken: body.access_token,
    refreshToken,
    expiresAt: Date.now() + Number(body.expires_in ?? 0) * 1000,
    canEdit: granted ? EDIT.every((scope) => granted.includes(scope)) : couldEdit,
  };
}
