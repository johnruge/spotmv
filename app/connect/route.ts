import { NextResponse, type NextRequest } from "next/server";
import { randomToken, signInUrl } from "@/lib/spotify/auth";
import { clientId, localOrigin } from "@/lib/spotify/config";
import { isTooOften } from "@/lib/spotify/routes";

/**
 * Starts signing in, to look at playlists, or with ?edit to change them too.
 * Public, because nobody is signed in yet.
 */
export function GET(request: NextRequest) {
  const id = clientId();
  const origin = localOrigin(request.headers);
  if (!id || !origin) return new NextResponse(null, { status: 404 });
  if (isTooOften()) return new NextResponse("Too many tries. Wait a minute.", { status: 429 });

  const state = randomToken();
  const verifier = randomToken();
  const response = NextResponse.redirect(
    signInUrl(id, `${origin}/callback`, state, verifier, request.nextUrl.searchParams.has("edit")),
  );
  // Lax, because the browser comes back here from Spotify's site.
  response.cookies.set("spotmv_sign_in", `${state}.${verifier}`, {
    httpOnly: true,
    sameSite: "lax",
    path: "/callback",
    maxAge: 600,
  });
  return response;
}
