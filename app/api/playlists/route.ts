import type { NextRequest } from "next/server";
import { answer, readOffset } from "@/lib/spotify/routes";

export function GET(request: NextRequest) {
  return answer(request, async (service) => service.listPlaylists(readOffset(request)));
}
