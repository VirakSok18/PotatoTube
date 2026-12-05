import { NextRequest, NextResponse } from "next/server";
import { getShortsFeed, searchChannels, searchYouTube } from "@/lib/youtube";
import type { VideoItem } from "@/lib/types";

const CATEGORY_POOLS: Record<string, string[]> = {
  All: [
    "trending youtube videos 2025",
    "pc gaming highlights new games",
    "new tech review gadgets 2025",
    "viral comedy podcast highlights",
    "new music video official 2025",
    "science space documentary short",
  ],
  Gaming: [
    "pc gaming highlights 2025",
    "valorant cs2 gaming montage",
    "new rpg indie game review",
    "minecraft gta gaming funny",
  ],
  Music: [
    "new music video official 2025",
    "live performance studio session",
    "lo-fi chill beats mix",
    "top pop hip hop songs",
  ],
  Tech: [
    "new tech review gadgets 2025",
    "pc build gpu benchmark",
    "ai coding software review",
    "smartphone camera comparison",
  ],
  Live: [
    "live stream gaming now",
    "lofi hip hop radio live",
    "live news world stream",
  ],
  Anime: [
    "anime review trailer 2025",
    "anime openings ost",
    "best anime fights breakdown",
  ],
  Sports: [
    "football basketball highlights",
    "ufc f1 sports highlights",
    "esports tournament highlights",
  ],
  Podcasts: [
    "podcast highlights interview",
    "tech comedy podcast clips",
    "deep dive podcast episode",
  ],
  News: [
    "world tech news today",
    "gaming news weekly roundup",
  ],
  Learning: [
    "science explained documentary",
    "history animated video essay",
    "programming tutorial project",
  ],
};

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  const category = req.nextUrl.searchParams.get("category")?.trim() || "All";
  const topicsParam = req.nextUrl.searchParams.get("topics")?.trim() || "";
  const keywordsParam = req.nextUrl.searchParams.get("keywords")?.trim() || "";
  const excludeParam = req.nextUrl.searchParams.get("exclude")?.trim() || "";
  const page = Math.max(1, Number(req.nextUrl.searchParams.get("page")) || 1);

  const excludeSet = new Set(
    excludeParam
      ? excludeParam
          .split(",")
          .map((id) => id.trim())
          .filter(Boolean)
      : []
  );

  try {
    if (q) {
      const searchQ = page === 1 ? q : `${q} ${page === 2 ? "highlights" : "full"}`;
      const [videos, channels] = await Promise.all([
        searchYouTube(searchQ, 28),
        page === 1 ? searchChannels(q) : Promise.resolve([]),
      ]);
      return NextResponse.json({ videos, channels, shorts: [], hasMore: page < 3 });
    }

    const userTopics = topicsParam
      ? topicsParam
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 4)
      : [];
    const userKeywords = keywordsParam
      ? keywordsParam
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean)
          .slice(0, 4)
      : [];

    const pool = CATEGORY_POOLS[category] || CATEGORY_POOLS.All;
    const queries: string[] = [];

    if (category === "All" && (userTopics.length > 0 || userKeywords.length > 0)) {
      if (page === 1) {
        // 1) New uploads from watched/saved creators
        if (userTopics[0]) queries.push(`${userTopics[0]} latest video`);
        // 2) New creators in the user's interest topics
        if (userKeywords[0]) queries.push(`${userKeywords[0]} best videos`);
        // 3) Fresh discovery outside their bubble
        queries.push(pool[0]);
      } else {
        const creator = userTopics[(page - 1) % Math.max(1, userTopics.length)];
        const kw = userKeywords[(page - 1) % Math.max(1, userKeywords.length)];
        if (creator) queries.push(`${creator} new upload`);
        if (kw) queries.push(`${kw} highlights`);
        queries.push(pool[page % pool.length]);
      }
    } else if (page === 1) {
      queries.push(pool[0], pool[1] || pool[0]);
    } else {
      const startIdx = ((page - 1) * 2) % pool.length;
      queries.push(pool[startIdx], pool[(startIdx + 1) % pool.length]);
    }

    const [batches, rawShorts] = await Promise.all([
      Promise.all(queries.map((query) => searchYouTube(query, 18))),
      page === 1 && category === "All"
        ? getShortsFeed(userTopics, Math.floor(Math.random() * 4) + 1)
        : Promise.resolve([]),
    ]);
    const shorts = rawShorts.filter((s) => !excludeSet.has(s.id));

    const seen = new Set<string>();
    const merged: VideoItem[] = [];
    const maxLen = Math.max(...batches.map((b) => b.length), 0);

    for (let i = 0; i < maxLen; i++) {
      for (const batch of batches) {
        const v = batch[i];
        if (!v || seen.has(v.id) || excludeSet.has(v.id)) continue;
        seen.add(v.id);
        merged.push(v);
        if (merged.length >= 32) break;
      }
      if (merged.length >= 32) break;
    }

    return NextResponse.json({
      videos: merged,
      shorts: shorts.slice(0, 8),
      hasMore: page < 5,
    });
  } catch (err) {
    console.error("[/api/feed]", err);
    return NextResponse.json({ videos: [], shorts: [], hasMore: false }, { status: 500 });
  }
}
