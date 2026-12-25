import type { NextRequest } from "next/server";
import { search } from "@/lib/vocab";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.slice(0, 60).trim() ?? "";
  // The same word always gives the same answer, so let browsers and the CDN remember it.
  // That keeps repeated or spammed searches from reaching the server at all.
  return Response.json(query ? search(query) : { sure: false, matches: [] }, {
    headers: { "Cache-Control": "public, max-age=3600, s-maxage=604800" },
  });
}
