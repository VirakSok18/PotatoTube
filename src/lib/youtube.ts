import yts from "yt-search";
import { Innertube } from "youtubei.js";
import type { VideoItem } from "@/lib/types";

interface RawYtsVideo {
  videoId?: string;
  title?: string;
  description?: string;
  thumbnail?: string;
  image?: string;
  timestamp?: string;
  seconds?: number;
  views?: number;
  ago?: string;
  author?: {
    name?: string;
    url?: string;
  };
}

let ytPromise: Promise<Innertube> | null = null;
function getInnertube(): Promise<Innertube> {
  if (!ytPromise) {
    ytPromise = Innertube.create({ retrieve_player: false }).catch((err) => {
      ytPromise = null;
      throw err;
    });
  }
  return ytPromise;
}

const searchCache = new Map<string, { data: VideoItem[]; expiresAt: number }>();
const videoCache = new Map<
  string,
  { data: { video: VideoItem | null; related: VideoItem[] }; expiresAt: number }
>();

function parseViewCount(text?: string): number {
  if (!text) return 0;
  const cleaned = text.replace(/,/g, "").toUpperCase();
  const match = cleaned.match(/([\d.]+)\s*([KMB])?/);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  if (!Number.isFinite(num)) return 0;
  const suffix = match[2];
  if (suffix === "B") return Math.round(num * 1_000_000_000);
  if (suffix === "M") return Math.round(num * 1_000_000);
  if (suffix === "K") return Math.round(num * 1_000);
  return Math.round(num);
}

function mapYtsVideo(v: RawYtsVideo): VideoItem | null {
  if (!v.videoId || !v.title) return null;
  const sec = typeof v.seconds === "number" ? v.seconds : 0;
  return {
    id: v.videoId,
    title: v.title,
    description: v.description || "",
    thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
    durationText:
      v.timestamp ||
      (sec > 0
        ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`
        : ""),
    durationSec: sec,
    views: typeof v.views === "number" ? v.views : 0,
    ago: v.ago || "",
    channelName: v.author?.name || "YouTube",
    channelUrl: v.author?.url || undefined,
    isShort: sec > 0 && sec <= 65,
  };
}

export interface ChannelSearchItem {
  name: string;
  handle: string;
  avatar: string;
}

export async function searchChannels(query: string): Promise<ChannelSearchItem[]> {
  const q = query.trim();
  if (!q) return [];
  try {
    const yt = await getInnertube();
    const res = await yt.search(q, { type: "channel" });
    const rawChannels = (res.channels || []) as unknown as Array<{
      author?: {
        name?: string;
        thumbnails?: Array<{ url?: string }>;
      };
      subscriber_count?: { text?: string };
    }>;

    const out: ChannelSearchItem[] = [];
    const seen = new Set<string>();
    for (const c of rawChannels) {
      const name = c.author?.name || "";
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      const rawUrl = c.author?.thumbnails?.[0]?.url || "";
      const avatar = rawUrl.startsWith("//") ? `https:${rawUrl}` : rawUrl;
      out.push({
        name,
        handle: c.subscriber_count?.text || "",
        avatar,
      });
      if (out.length >= 6) break;
    }
    return out;
  } catch {
    return [];
  }
}

export async function searchYouTube(
  query: string,
  limit = 24
): Promise<VideoItem[]> {
  const q = query.trim();
  if (!q) return [];

  const cacheKey = `${q.toLowerCase()}::${limit}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const seen = new Set<string>();
  const out: VideoItem[] = [];

  // Primary: youtubei.js (handles Game Hubs like "valorant", Shorts, and all YouTube layouts)
  try {
    const yt = await getInnertube();
    const res = await yt.search(q, { type: "video" });
    const rawVideos = (res.videos || []) as unknown as Array<{
      id?: string;
      video_id?: string;
      title?: { text?: string } | string;
      duration?: { text?: string; seconds?: number };
      view_count?: { text?: string };
      short_view_count?: { text?: string };
      published?: { text?: string };
      author?: {
        name?: string;
        url?: string;
        thumbnails?: Array<{ url?: string }>;
      };
    }>;

    for (const v of rawVideos) {
      const id = v.id || v.video_id;
      const title =
        typeof v.title === "string" ? v.title : v.title?.text || "";
      if (!id || !title || seen.has(id)) continue;
      seen.add(id);

      const sec = typeof v.duration?.seconds === "number" ? v.duration.seconds : 0;
      const viewText = v.short_view_count?.text || v.view_count?.text || "";
      const rawAvatar = v.author?.thumbnails?.[0]?.url || "";
      const channelAvatar = rawAvatar.startsWith("//")
        ? `https:${rawAvatar}`
        : rawAvatar;

      out.push({
        id,
        title,
        description: "",
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        durationText: v.duration?.text || "",
        durationSec: sec,
        views: parseViewCount(viewText),
        ago: v.published?.text || "",
        channelName: v.author?.name || "YouTube",
        channelUrl: v.author?.url || undefined,
        channelAvatar: channelAvatar || undefined,
        isShort: sec > 0 && sec <= 65,
      });
      if (out.length >= limit) break;
    }
  } catch (err) {
    console.error("[searchYouTube:youtubei]", err);
  }

  // Fallback: yt-search if youtubei returned nothing
  if (out.length === 0) {
    try {
      const res = await yts(q);
      for (const raw of (res.videos || []) as RawYtsVideo[]) {
        const mapped = mapYtsVideo(raw);
        if (!mapped || seen.has(mapped.id)) continue;
        seen.add(mapped.id);
        out.push(mapped);
        if (out.length >= limit) break;
      }
    } catch (err) {
      console.error("[searchYouTube:yts]", err);
    }
  }

  if (out.length > 0) {
    searchCache.set(cacheKey, {
      data: out,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
  }
  return out;
}

export async function getVideoDetail(videoId: string): Promise<{
  video: VideoItem | null;
  related: VideoItem[];
}> {
  const cached = videoCache.get(videoId);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  try {
    const raw = (await yts({ videoId })) as unknown as RawYtsVideo;
    const video = mapYtsVideo(raw);
    if (!video) return { video: null, related: [] };

    const relQuery = `${video.channelName} ${video.title
      .split(" ")
      .slice(0, 4)
      .join(" ")}`;
    const relatedRaw = await searchYouTube(relQuery, 16);
    const related = relatedRaw.filter((v) => v.id !== video.id).slice(0, 12);
    const result = { video, related };
    videoCache.set(videoId, {
      data: result,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
    return result;
  } catch (err) {
    console.error("[getVideoDetail]", err);
    return { video: null, related: [] };
  }
}

const KIDS_BLOCK_RE =
  /\b(nursery|rhymes?|cocomelon|baby|kids|toddler|abc\s*song|finger\s*family|jolly|peppa|blippi|pinkfong|lullaby|bedtime|preschool|kindergarten)\b/i;

const SHORTS_DISCOVERY_POOL = [
  "trending viral shorts",
  "funny comedy shorts",
  "tech gadgets shorts",
  "food cooking shorts",
  "sports highlights shorts",
  "science cool facts shorts",
  "movie scenes shorts",
  "music live clip shorts",
  "travel nature shorts",
  "gaming highlights shorts",
];

export async function getShortsFeed(
  topics: string[] = [],
  page = 1,
  keywords: string[] = [],
  excludeIds: string[] = []
): Promise<VideoItem[]> {
  const queries: string[] = [];
  if (topics.length > 0 || keywords.length > 0) {
    const creator = topics[(page - 1) % Math.max(1, topics.length)];
    const kw = keywords[(page - 1) % Math.max(1, keywords.length)];
    if (creator) queries.push(`${creator} shorts`);
    if (kw) queries.push(`${kw} shorts`);
    queries.push(
      SHORTS_DISCOVERY_POOL[(page - 1) % SHORTS_DISCOVERY_POOL.length]
    );
  } else {
    const start = ((page - 1) * 3) % SHORTS_DISCOVERY_POOL.length;
    queries.push(
      SHORTS_DISCOVERY_POOL[start],
      SHORTS_DISCOVERY_POOL[(start + 1) % SHORTS_DISCOVERY_POOL.length],
      SHORTS_DISCOVERY_POOL[(start + 2) % SHORTS_DISCOVERY_POOL.length]
    );
  }

  const seen = new Set<string>(excludeIds);
  const shorts: VideoItem[] = [];

  const isClean = (title: string, author: string) =>
    !KIDS_BLOCK_RE.test(title) && !KIDS_BLOCK_RE.test(author);

  // Extract genuine vertical 9:16 YouTube Shorts from Shorts shelves (ReelShelf / ShortsLockupView)
  try {
    const yt = await getInnertube();
    const searches = await Promise.all(
      queries.map((q) => yt.search(q).catch(() => null))
    );

    for (const res of searches) {
      if (!res?.results) continue;
      for (const item of res.results as unknown as Array<{
        type?: string;
        contents?: Array<{
          type?: string;
          id?: string;
          video_id?: string;
          entity_id?: string;
          on_tap_endpoint?: { payload?: { videoId?: string } };
          overlay_metadata?: {
            primary_text?: { text?: string };
            secondary_text?: { text?: string };
          };
          title?: { text?: string };
          accessibility_text?: string;
        }>;
        items?: Array<{
          type?: string;
          id?: string;
          video_id?: string;
          entity_id?: string;
          on_tap_endpoint?: { payload?: { videoId?: string } };
          overlay_metadata?: {
            primary_text?: { text?: string };
            secondary_text?: { text?: string };
          };
          title?: { text?: string };
          accessibility_text?: string;
        }>;
      }>) {
        if (item?.type !== "ReelShelf" && item?.type !== "GridShelfView") {
          continue;
        }
        const shelfItems = item.contents || item.items || [];
        for (const s of shelfItems) {
          const id =
            s.on_tap_endpoint?.payload?.videoId ||
            s.id ||
            s.video_id ||
            (s.entity_id?.startsWith("shorts-shelf-item-")
              ? s.entity_id.replace("shorts-shelf-item-", "")
              : "");
          const title =
            s.overlay_metadata?.primary_text?.text ||
            s.title?.text ||
            s.accessibility_text?.split(",")[0] ||
            "Short";
          if (!id || seen.has(id) || !isClean(title, "")) continue;
          seen.add(id);
          shorts.push({
            id,
            title,
            thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            durationText: "",
            durationSec: 45,
            views: parseViewCount(s.overlay_metadata?.secondary_text?.text),
            ago: "",
            channelName: "YouTube Shorts",
            isShort: true,
          });
          if (shorts.length >= 20) break;
        }
        if (shorts.length >= 20) break;
      }
      if (shorts.length >= 20) break;
    }
  } catch (err) {
    console.error("[getShortsFeed:reels]", err);
  }

  // Fallback to <=60s #shorts clips if shelves returned fewer than 6
  if (shorts.length < 6) {
    const lists = await Promise.all(
      queries.map((q) => searchYouTube(`${q} #shorts`, 20))
    );
    for (const list of lists) {
      for (const v of list) {
        if (
          seen.has(v.id) ||
          !isClean(v.title, v.channelName) ||
          v.durationSec <= 0 ||
          v.durationSec > 60
        ) {
          continue;
        }
        seen.add(v.id);
        shorts.push({ ...v, isShort: true });
        if (shorts.length >= 20) break;
      }
      if (shorts.length >= 20) break;
    }
  }

  // Shuffle Shorts so every visit/refresh feels fresh instead of repeating the same order
  for (let i = shorts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shorts[i], shorts[j]] = [shorts[j], shorts[i]];
  }

  return shorts;
}
