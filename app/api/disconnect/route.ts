import type { NextRequest } from "next/server";
import { disconnect } from "@/lib/spotify/connection";
import { answer } from "@/lib/spotify/routes";

export function POST(request: NextRequest) {
  return answer(request, async () => disconnect());
}
