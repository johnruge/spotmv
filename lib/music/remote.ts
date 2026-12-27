import type { HistoryStore, Save } from "./history";
import { MusicError, type MusicErrorCode, type MusicService, type Page, type Playlist, type PlaylistItem } from "./service";

const CODES: readonly MusicErrorCode[] = [
  "signed_out", "not_found", "forbidden", "invalid_request", "quota_exceeded", "no_backup", "unavailable",
];

/** The user's own library, through this app's server. The browser never talks to Spotify. */
export class RemoteMusicService implements MusicService {
  listPlaylists(offset = 0): Promise<Page<Playlist>> {
    return call(`/api/playlists?offset=${offset}`);
  }

  getPlaylist(id: string): Promise<Playlist> {
    return call(`/api/playlists/${id}`);
  }

  listItems(id: string, offset = 0, fresh = false): Promise<Page<PlaylistItem>> {
    return call(`/api/playlists/${id}/items?offset=${offset}${fresh ? "&fresh" : ""}`);
  }

  addTracks(id: string, uris: readonly string[], position?: number): Promise<void> {
    return call(`/api/playlists/${id}/items`, "POST", { uris, position });
  }

  removeTracks(id: string, uris: readonly string[]): Promise<void> {
    return call(`/api/playlists/${id}/items`, "DELETE", { uris });
  }

  replaceTracks(id: string, uris: readonly string[]): Promise<void> {
    return call(`/api/playlists/${id}/items`, "PUT", { uris });
  }
}

/** Saves kept on this computer by the server, so they outlast the page. */
export class RemoteHistory implements HistoryStore {
  list(): Promise<readonly Save[]> {
    return call("/api/history");
  }

  put(save: Save): Promise<void> {
    return call("/api/history", "PUT", save);
  }
}

async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let response: Response;
  let answer: unknown;
  try {
    response = await fetch(path, { method, body: body ? JSON.stringify(body) : undefined });
    answer = await response.json();
  } catch {
    throw new MusicError("unavailable", "Couldn't reach the server");
  }
  if (response.ok) return answer as T;
  const { code, retryAt } = answer as { code?: MusicErrorCode; retryAt?: string };
  throw new MusicError(code && CODES.includes(code) ? code : "unavailable", "The request failed", retryAt);
}
