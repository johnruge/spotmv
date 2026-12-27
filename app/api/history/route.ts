import type { NextRequest } from "next/server";
import { isSave } from "@/lib/music/history";
import { HistoryFiles } from "@/lib/spotify/history-files";
import { answer, readJson } from "@/lib/spotify/routes";
import { MusicError } from "@/lib/music/service";

/** Room for 100,000 songs in Liked Songs, before and after, and then some. */
const LARGEST = 20_000_000;

export function GET(request: NextRequest) {
  return answer(request, ({ userId }) => new HistoryFiles(userId).list());
}

export function PUT(request: NextRequest) {
  return answer(request, async ({ userId }) => {
    const save = await readJson(request, LARGEST);
    if (!isSave(save)) throw new MusicError("no_backup", "Not a save");
    await new HistoryFiles(userId).put(save);
  });
}
