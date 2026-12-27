import type { NextRequest } from "next/server";
import { LIKED_SONGS, MusicError, writeLimit, type MusicErrorCode } from "@/lib/music/service";
import { clientId, localOrigin } from "./config";
import { connectionFor } from "./connection";
import type { SpotifyMusicService } from "./service";

export const SESSION_COOKIE = "spotmv_session";

const STATUS: Record<MusicErrorCode, number> = {
  signed_out: 401,
  forbidden: 403,
  not_found: 404,
  invalid_request: 400,
  no_backup: 500,
  quota_exceeded: 429,
  unavailable: 502,
};

/** Whether a request came from this copy's own pages, on this computer. */
export function isOurs(request: NextRequest): boolean {
  const origin = localOrigin(request.headers);
  if (!clientId() || !origin) return false;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  // Browsers always say where a write comes from.
  return request.method === "GET" || request.headers.get("origin") === origin;
}

/**
 * Every route that touches the user's playlists goes through here. It needs our
 * own page, on this computer, signed in. Errors leave as a code and nothing more.
 */
export async function answer(
  request: NextRequest,
  work: (service: SpotifyMusicService) => Promise<unknown>,
): Promise<Response> {
  try {
    if (!isOurs(request)) throw new MusicError("not_found", "Not available here");
    const service = connectionFor(request.cookies.get(SESSION_COOKIE)?.value);
    if (!service) throw new MusicError("signed_out", "Not signed in");
    const result = await work(service);
    return Response.json(result ?? {}, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const known = error instanceof MusicError ? error : null;
    if (!known) console.error("Unexpected error", error instanceof Error ? error.message : "");
    const code = known?.code ?? "unavailable";
    return Response.json({ code, retryAt: known?.retryAt }, { status: STATUS[code] });
  }
}

export function readId(id: string): string {
  if (id !== LIKED_SONGS && !/^[A-Za-z0-9]{1,64}$/.test(id)) throw invalid();
  return id;
}

export function readOffset(request: NextRequest): number {
  const offset = Number(request.nextUrl.searchParams.get("offset") ?? 0);
  if (!Number.isInteger(offset) || offset < 0 || offset > 100_000) throw invalid();
  return offset;
}

/** Reads a body no longer than `most`. */
export async function readJson(request: NextRequest, most: number): Promise<unknown> {
  const text = await request.text();
  if (text.length > most) throw invalid();
  try {
    return JSON.parse(text);
  } catch {
    throw invalid();
  }
}

/** The songs a write carries. An empty list is only right when replacing. */
export async function readWrite(request: NextRequest, id: string, allowEmpty = false) {
  const { uris, position } = ((await readJson(request, 20_000)) ?? {}) as { uris?: unknown; position?: unknown };
  const kinds = id === LIKED_SONGS ? /^spotify:track:[A-Za-z0-9]{1,64}$/ : /^spotify:(track|episode):[A-Za-z0-9]{1,64}$/;
  if (
    !Array.isArray(uris) ||
    uris.length > writeLimit(id) ||
    (uris.length === 0 && !allowEmpty) ||
    !uris.every((uri): uri is string => typeof uri === "string" && kinds.test(uri))
  ) {
    throw invalid();
  }
  if (position === undefined) return { uris, position };
  if (typeof position !== "number" || !Number.isInteger(position) || position < 0) throw invalid();
  return { uris, position };
}

const recent: number[] = [];

/** For the two public routes. Signing in takes one of each, so ten a minute is plenty. */
export function isTooOften(): boolean {
  const now = Date.now();
  while (recent.length > 0 && recent[0]! < now - 60_000) recent.shift();
  if (recent.length >= 10) return true;
  recent.push(now);
  return false;
}

function invalid(): MusicError {
  return new MusicError("invalid_request", "The request isn't valid");
}
