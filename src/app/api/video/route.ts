import { NextRequest, NextResponse } from "next/server";
import { getVideoDetail } from "@/lib/youtube";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim() || "";
  if (!id) {
    return NextResponse.json({ video: null, related: [] }, { status: 400 });
  }
  const data = await getVideoDetail(id);
  return NextResponse.json(data);
}
