// Loaded before the server in the browser tests. It answers in Spotify's place,
// with invented songs, and refuses every other address, so nothing real is reached.

const ME = "me";
const track = (n) => ({
  item: {
    type: "track",
    uri: `spotify:track:t${n}`,
    name: `Song ${n}`,
    artists: [{ name: n % 2 ? "The Odds" : "Evenly" }],
    album: { name: `Album ${n % 5}`, release_date: `20${10 + (n % 9)}` },
    duration_ms: 120_000 + n * 1000,
  },
  added_at: "2025-01-01T00:00:00Z",
});
const songs = (from, to) => Array.from({ length: to - from }, (_, i) => track(from + i));

const playlists = new Map(
  [
    { id: "long", name: "Long drive", owner: ME, items: songs(0, 130) },
    { id: "short", name: "Short walk", owner: ME, items: songs(200, 206) },
    { id: "theirs", name: "Someone else’s", owner: "them", items: songs(300, 310) },
  ].map((p) => [p.id, { ...p, version: 1 }]),
);
let canEdit = false;
let liked = songs(400, 460);

const describe = ({ id, name, owner, items, version }) => ({
  id, name, owner: { id: owner }, snapshot_id: `${id}-${version}`, items: { total: items.length },
});
const json = (body, status = 200) => Response.json(body, { status });
const page = (all, query, limit) => {
  const offset = Number(query.get("offset") ?? 0);
  return json({ items: all.slice(offset, offset + limit), total: all.length });
};

function api(method, path, query, body) {
  if (method !== "GET" && !canEdit) return json({}, 403);
  if (path === "/me") return json({ id: ME });
  if (path === "/me/playlists") return page([...playlists.values()].map(describe), query, 50);
  if (path === "/me/tracks") {
    return page(liked.map(({ item, added_at }) => ({ track: item, added_at })), query, Number(query.get("limit")));
  }
  if (path === "/me/library") {
    const uris = query.get("uris").split(",");
    if (uris.length > 40) return json({}, 400);
    liked = liked.filter(({ item }) => !uris.includes(item.uri));
    if (method === "PUT") liked = [...uris.map((uri) => track(Number(uri.split(":t").at(-1)))), ...liked];
    return new Response(null, { status: 200 });
  }
  const [, id, items] = /^\/playlists\/(\w+)(\/items)?$/.exec(path) ?? [];
  const playlist = playlists.get(id);
  if (!playlist) return json({}, 404);
  if (!items) return json(describe(playlist));
  if (playlist.owner !== ME) return json({}, 403);
  if (method === "GET") return page(playlist.items, query, 100);

  const uris = body.uris ?? body.items.map(({ uri }) => uri);
  if (uris.length > 100) return json({}, 400);
  const added = uris.map((uri) => track(Number(uri.split(":t").at(-1))));
  if (method === "POST") playlist.items = playlist.items.toSpliced(body.position ?? playlist.items.length, 0, ...added);
  if (method === "PUT") playlist.items = added;
  if (method === "DELETE") playlist.items = playlist.items.filter(({ item }) => !uris.includes(item.uri));
  playlist.version += 1;
  return json({ snapshot_id: `${id}-${playlist.version}` });
}

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input);
  if (url.href === "https://accounts.spotify.com/api/token") {
    const [access, refresh] = [crypto.randomUUID(), crypto.randomUUID()];
    // The code stands for what the user agreed to.
    if (init.body.get("code") === "edit") canEdit = true;
    const scope = canEdit ? "playlist-modify-public playlist-modify-private user-library-modify" : "";
    return json({ access_token: access, refresh_token: refresh, expires_in: 3600, scope });
  }
  if (url.origin !== "https://api.spotify.com") throw new Error("Tests may not leave this computer");
  const body = init.body ? JSON.parse(init.body) : undefined;
  return api(init.method ?? "GET", url.pathname.replace("/v1", ""), url.searchParams, body);
};
