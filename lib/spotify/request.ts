import { MusicError } from "@/lib/music/service";

const API = "https://api.spotify.com/v1";
/** Few enough at once that a big library doesn't trip Spotify's rate limit. */
const AT_ONCE = 4;
/** A wait longer than this isn't a short pause, so it's treated as the quota. */
const LONGEST_PAUSE = 10;

export interface Call {
  readonly method?: "GET" | "POST" | "PUT" | "DELETE";
  readonly path: string;
  readonly query?: Record<string, string>;
  readonly body?: unknown;
}

/** When Spotify may be asked again, in milliseconds since 1970. */
export interface Quota {
  blockedUntil: number;
}

export type SpotifyRequest = (call: Call) => Promise<unknown>;

/** Sends requests to Spotify, a few at a time, and stops completely once the quota is used up. */
export function createRequest(
  getToken: (rejected?: string) => Promise<string>,
  quota: Quota = { blockedUntil: 0 },
): SpotifyRequest {
  let running = 0;
  const waiting: (() => void)[] = [];

  async function send(call: Call, attempt = 0, rejected?: string): Promise<unknown> {
    // Asking again would only make the wait longer.
    if (Date.now() < quota.blockedUntil) throw quotaError(quota.blockedUntil);
    const token = await getToken(rejected);
    const response = await fetchFrom(call, token);
    if (response.status === 401) {
      if (rejected) throw new MusicError("signed_out", "Spotify no longer accepts this sign-in");
      return send(call, attempt, token);
    }
    if (response.status === 429) {
      const seconds = Number(response.headers.get("retry-after")) || 0;
      const reason = await reasonIn(response);
      if (reason !== "QUOTA_EXCEEDED" && seconds <= LONGEST_PAUSE && attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, Math.max(seconds, 1) * 1000));
        return send(call, attempt + 1, rejected);
      }
      // Without a time from Spotify, an hour is a careful guess.
      quota.blockedUntil = Date.now() + (seconds || 3600) * 1000;
      throw quotaError(quota.blockedUntil);
    }
    if (!response.ok) throw new MusicError(codeFor(response.status), `Spotify answered ${response.status}`);
    const text = await response.text();
    try {
      return text ? JSON.parse(text) : null;
    } catch {
      throw new MusicError("unavailable", "Spotify's answer couldn't be read");
    }
  }

  return async (call) => {
    if (running >= AT_ONCE) await new Promise<void>((resolve) => waiting.push(resolve));
    else running += 1;
    try {
      return await send(call);
    } finally {
      // Hands the place straight to the next in line, if there is one.
      const next = waiting.shift();
      if (next) next();
      else running -= 1;
    }
  };
}

async function fetchFrom({ method = "GET", path, query, body }: Call, token: string): Promise<Response> {
  try {
    return await fetch(`${API}${path}${query ? `?${new URLSearchParams(query)}` : ""}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new MusicError("unavailable", "Couldn't reach Spotify");
  }
}

async function reasonIn(response: Response): Promise<unknown> {
  try {
    return (await response.json()).error.reason;
  } catch {
    return null;
  }
}

function codeFor(status: number) {
  if (status === 400) return "invalid_request";
  if (status === 403) return "forbidden";
  return status === 404 ? "not_found" : "unavailable";
}

function quotaError(until: number): MusicError {
  return new MusicError("quota_exceeded", "Spotify's limit was reached", new Date(until).toISOString());
}
