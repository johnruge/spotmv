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
  // Only our own pages and the address bar may start this.
  if (["cross-site", "same-site"].includes(request.headers.get("sec-fetch-site") ?? "")) {
    return new NextResponse(null, { status: 404 });
  }
  if (isTooOften()) return new NextResponse("Too many tries. Wait a minute.", { status: 429 });

  const edit = request.nextUrl.searchParams.get("edit");
  const asked = edit && /^[0-9a-f-]{36}$/.test(edit) ? edit : "";
  const state = randomToken();
  const verifier = randomToken();
  const response = NextResponse.redirect(
    signInUrl(id, `${origin}/callback`, state, verifier, edit !== null),
  );
  // Lax, because the browser comes back here from Spotify's site.
  response.cookies.set("spotmv_sign_in", `${state}.${verifier}.${asked}`, {
    httpOnly: true,
    sameSite: "lax",
    path: "/callback",
    maxAge: 600,
  });
  return response;
}
