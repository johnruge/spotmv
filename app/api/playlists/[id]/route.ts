import type { NextRequest } from "next/server";
import { answer, readId } from "@/lib/spotify/routes";

export function GET(request: NextRequest, { params }: RouteContext<"/api/playlists/[id]">) {
  return answer(request, async (service) => service.getPlaylist(readId((await params).id)));
}
