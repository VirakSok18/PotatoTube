import { NextRequest, NextResponse } from "next/server";
import { getShortsFeed } from "@/lib/youtube";

export async function GET(req: NextRequest) {
  const topicsParam = req.nextUrl.searchParams.get("topics")?.trim() || "";
  const keywordsParam = req.nextUrl.searchParams.get("keywords")?.trim() || "";
  const excludeParam = req.nextUrl.searchParams.get("exclude")?.trim() || "";
  const page = Math.max(1, Number(req.nextUrl.searchParams.get("page")) || 1);

  const topics = topicsParam
    ? topicsParam.split(",").map((t) => t.trim()).filter(Boolean)
    : [];
  const keywords = keywordsParam
    ? keywordsParam.split(",").map((k) => k.trim()).filter(Boolean)
    : [];
  const exclude = excludeParam
    ? excludeParam.split(",").map((id) => id.trim()).filter(Boolean)
    : [];

  const shorts = await getShortsFeed(topics, page, keywords, exclude);
  return NextResponse.json({ shorts, page });
}
