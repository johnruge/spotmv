import { timingSafeEqual } from "node:crypto";
import { MusicError } from "@/lib/music/service";
import { exchangeCode, randomToken, refreshTokens, type Tokens } from "./auth";
import { clientId } from "./config";
import { deleteOld, HISTORY } from "./history-files";
import { createRequest, type Quota } from "./request";
import { SpotifyMusicService } from "./service";
import { deletePrivate, readPrivate, writePrivate } from "./storage";

const FILE = "session";

/** One person uses each copy, so there is one session. The browser only ever holds its id. */
interface Session extends Tokens {
  readonly id: string;
  readonly userId: string;
}

interface State {
  /** Outlasts a sign-in, because connecting again doesn't reset it. */
  readonly quota: Quota;
  /** Undefined until the file has been read. */
  session?: Session | null;
  service?: SpotifyMusicService;
  refreshing?: Promise<Session>;
}

// Next.js can load this file more than once, and all of them have to share this.
const shared = globalThis as { spotmvConnection?: State };
const state = (shared.spotmvConnection ??= { quota: { blockedUntil: 0 } });

/** The user's Spotify, if the browser holds the id of the session. */
export function connectionFor(sessionId: string | undefined): SpotifyMusicService | null {
  if (state.session === undefined) {
    deleteOld();
    state.session = readPrivate(FILE) as Session | null;
  }
  const { session } = state;
  if (!clientId() || !session || !sessionId || !isSame(session.id, sessionId)) return null;
  return (state.service ??= new SpotifyMusicService(createRequest(getToken, state.quota), session.userId));
}

/** Whether Spotify has agreed to changes. Only means something for a connected user. */
export function canEdit(): boolean {
  return state.session?.canEdit ?? false;
}

/** Finishes signing in. Returns the new session's id. */
export async function connect(redirectUri: string, code: string, verifier: string): Promise<string> {
  const tokens = await exchangeCode(clientId()!, redirectUri, code, verifier);
  const me = (await createRequest(async () => tokens.accessToken, state.quota)({ path: "/me" })) as { id?: unknown } | null;
  if (typeof me?.id !== "string") throw new MusicError("unavailable", "Spotify didn't say who signed in");
  forgetSession();
  const session = { ...tokens, id: randomToken(), userId: me.id };
  save(session);
  return session.id;
}

/** Deletes everything kept about the user: the tokens, what was read and the history. */
export function disconnect(): void {
  forgetSession();
  deletePrivate(HISTORY);
}

function forgetSession(): void {
  deletePrivate(FILE);
  state.session = null;
  state.service = undefined;
  state.refreshing = undefined;
}

/** A token that works, or a new one if Spotify just turned `rejected` down. */
async function getToken(rejected?: string): Promise<string> {
  const { session } = state;
  if (!session) throw new MusicError("signed_out", "Not signed in");
  const isFresh = session.expiresAt > Date.now() + 60_000 && session.accessToken !== rejected;
  if (isFresh) return session.accessToken;
  // A refresh token may only work once, so everyone waits for the same refresh.
  state.refreshing ??= refresh(session).finally(() => (state.refreshing = undefined));
  return (await state.refreshing).accessToken;
}

async function refresh(session: Session): Promise<Session> {
  try {
    const next = { ...session, ...(await refreshTokens(clientId()!, session)) };
    // Disconnected while this was on its way.
    if (state.session?.id !== session.id) throw new MusicError("signed_out", "Not signed in");
    save(next);
    return next;
  } catch (error) {
    if (error instanceof MusicError && error.code === "signed_out" && state.session?.id === session.id) forgetSession();
    throw error;
  }
}

function save(session: Session): void {
  writePrivate(FILE, session);
  state.session = session;
}

function isSame(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}
