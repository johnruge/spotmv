import { NextResponse, type NextRequest } from "next/server";
import { MusicError } from "@/lib/music/service";
import { clientId, localOrigin } from "@/lib/spotify/config";
import { canEdit, connect } from "@/lib/spotify/connection";
import { isTooOften, SESSION_COOKIE } from "@/lib/spotify/routes";

/** Where Spotify sends the browser back to. Public, but only useful to the browser that started. */
export async function GET(request: NextRequest) {
  const origin = localOrigin(request.headers);
  if (!clientId() || !origin) return new NextResponse(null, { status: 404 });

  const finish = (result?: Record<string, string>) => {
    const response = NextResponse.redirect(`${origin}/playlists${result ? `?${new URLSearchParams(result)}` : ""}`);
    response.cookies.set("spotmv_sign_in", "", { path: "/callback", maxAge: 0 });
    return response;
  };

  const { searchParams } = request.nextUrl;
  const [state, verifier, asked] = request.cookies.get("spotmv_sign_in")?.value.split(".") ?? [];
  const code = searchParams.get("code");
  if (!state || !verifier || searchParams.get("state") !== state) return finish({ problem: "unavailable" });
  // Checked after the state, so another website can't use up the tries.
  if (isTooOften()) return new NextResponse("Too many tries. Wait a minute.", { status: 429 });
  if (!code || code.length > 2000) return finish({ problem: "cancelled" });

  try {
    const sessionId = await connect(`${origin}/callback`, code, verifier);
    const response = finish(asked && canEdit() ? { agreed: asked } : undefined);
    response.cookies.set(SESSION_COOKIE, sessionId, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      // Spotify ends a sign-in after 180 days.
      maxAge: 180 * 24 * 60 * 60,
    });
    return response;
  } catch (error) {
    return finish({ problem: error instanceof MusicError ? error.code : "unavailable" });
  }
}
