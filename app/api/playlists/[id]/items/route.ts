import type { NextRequest } from "next/server";
import { answer, readId, readOffset, readWrite } from "@/lib/spotify/routes";

type Context = RouteContext<"/api/playlists/[id]/items">;

export function GET(request: NextRequest, { params }: Context) {
  const fresh = request.nextUrl.searchParams.has("fresh");
  return answer(request, async (service) => service.listItems(readId((await params).id), readOffset(request), fresh));
}

export function POST(request: NextRequest, { params }: Context) {
  return answer(request, async (service) => {
    const id = readId((await params).id);
    const { uris, position } = await readWrite(request, id);
    await service.addTracks(id, uris, position);
  });
}

export function PUT(request: NextRequest, { params }: Context) {
  return answer(request, async (service) => {
    const id = readId((await params).id);
    await service.replaceTracks(id, (await readWrite(request, id, true)).uris);
  });
}

export function DELETE(request: NextRequest, { params }: Context) {
  return answer(request, async (service) => {
    const id = readId((await params).id);
    await service.removeTracks(id, (await readWrite(request, id)).uris);
  });
}
