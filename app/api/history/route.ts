import type { NextRequest } from "next/server";
import { isSave } from "@/lib/music/history";
import { HistoryFiles } from "@/lib/spotify/history-files";
import { answer, readJson } from "@/lib/spotify/routes";
import { MusicError } from "@/lib/music/service";

/** Two full playlists of 10,000 songs, before and after, come to less than this. */
const LARGEST = 4_000_000;

export function GET(request: NextRequest) {
  return answer(request, ({ userId }) => new HistoryFiles(userId).list());
}

export function PUT(request: NextRequest) {
  return answer(request, async ({ userId }) => {
    const save = await readJson(request, LARGEST);
    if (!isSave(save)) throw new MusicError("invalid_request", "Not a save");
    await new HistoryFiles(userId).put(save);
  });
}
