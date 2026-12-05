import { NextRequest, NextResponse } from "next/server";
import { Innertube } from "youtubei.js";
import type { VideoItem } from "@/lib/types";

interface ChannelProfileData {
  id: string;
  name: string;
  handle: string;
  subscribers: string;
  description: string;
  avatar: string;
  banner: string;
  videos: VideoItem[];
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

function normalizeUrl(url?: string): string {
  if (!url) return "";
  return url.startsWith("//") ? `https:${url}` : url;
}

const channelCache = new Map<
  string,
  { data: ChannelProfileData; expiresAt: number }
>();

export async function GET(req: NextRequest) {
  const name = req.nextUrl.searchParams.get("name")?.trim() || "";
  if (!name) {
    return NextResponse.json({ channel: null }, { status: 400 });
  }

  const key = name.toLowerCase();
  const cached = channelCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return NextResponse.json({ channel: cached.data });
  }

  try {
    const yt = await getInnertube();
    const searchRes = await yt.search(name, { type: "channel" });
    const rawChannels = (searchRes.channels || []) as unknown as Array<{
      id?: string;
      author?: {
        id?: string;
        name?: string;
        thumbnails?: Array<{ url?: string }>;
      };
      subscriber_count?: { text?: string };
      video_count?: { text?: string };
    }>;

    const targetLower = name.toLowerCase().replace(/^@/, "").trim();
    const targetNorm = targetLower.replace(/[^a-z0-9]/g, "");

    const firstChannel =
      // 1. Exact name or handle match
      rawChannels.find((c) => {
        const cName = (c.author?.name || "").toLowerCase().trim();
        const cHandle = (c.subscriber_count?.text || "")
          .toLowerCase()
          .replace(/^@/, "")
          .trim();
        return cName === targetLower || (cHandle && cHandle === targetLower);
      }) ||
      // 2. Normalized match (ignoring spaces/punctuation)
      rawChannels.find((c) => {
        const cNorm = (c.author?.name || "")
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "");
        return targetNorm.length > 0 && cNorm === targetNorm;
      }) ||
      // 3. StartsWith match
      rawChannels.find((c) =>
        (c.author?.name || "").toLowerCase().trim().startsWith(targetLower)
      ) ||
      // 4. Fallback to top search result
      rawChannels[0] ||
      null;

    const channelId = firstChannel?.id || firstChannel?.author?.id;
    if (!channelId) {
      return NextResponse.json({ channel: null });
    }

    const ch = await yt.getChannel(channelId);
    const videosTab = await ch.getVideos().catch(() => null);

    const meta = ch.metadata as unknown as {
      title?: string;
      description?: string;
      avatar?: Array<{ url?: string }>;
      vanity_channel_url?: string;
    };
    const header = ch.header as unknown as {
      banner?: Array<{ url?: string }>;
      author?: { thumbnails?: Array<{ url?: string }> };
      subscribers?: { text?: string };
      content?: {
        banner?: { image?: Array<{ url?: string }> };
      };
    };

    const avatar = normalizeUrl(
      meta?.avatar?.[0]?.url ||
        header?.author?.thumbnails?.[0]?.url ||
        firstChannel?.author?.thumbnails?.[0]?.url
    );
    const banner = normalizeUrl(
      header?.content?.banner?.image?.[0]?.url || header?.banner?.[0]?.url
    );
    const subscribers =
      header?.subscribers?.text ||
      firstChannel?.subscriber_count?.text ||
      "";

    const rawVideos = (videosTab?.videos || []) as unknown as Array<{
      id?: string;
      video_id?: string;
      content_id?: string;
      title?: { text?: string } | string;
      metadata?: {
        title?: { text?: string };
        metadata?: {
          metadata_rows?: Array<{
            metadata_parts?: Array<{ text?: { text?: string } }>;
          }>;
        };
      };
      duration?: { text?: string; seconds?: number };
      published?: { text?: string };
    }>;

    const channelTitle = meta?.title || firstChannel?.author?.name || name;
    const videos: VideoItem[] = [];
    const seen = new Set<string>();

    for (const v of rawVideos) {
      const id = v.id || v.video_id || v.content_id;
      const title =
        (typeof v.title === "string" ? v.title : v.title?.text) ||
        v.metadata?.title?.text ||
        "";
      if (!id || !title || seen.has(id)) continue;
      seen.add(id);
      const sec =
        typeof v.duration?.seconds === "number" ? v.duration.seconds : 0;
      const allMetaParts = (
        v.metadata?.metadata?.metadata_rows || []
      ).flatMap(
        (row) =>
          row.metadata_parts?.map((p) => p.text?.text || "").filter(Boolean) ||
          []
      );
      const viewsPart =
        allMetaParts.find((p) => /view/i.test(p)) ||
        allMetaParts.find((p) => /^[\d.,]+\s*[KMB]?$/i.test(p.trim())) ||
        "";
      const agoPart =
        allMetaParts.find((p) =>
          /ago|streamed|premiered|hour|day|week|month|year/i.test(p)
        ) || "";
      const ago = v.published?.text || agoPart || "";

      videos.push({
        id,
        title,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        durationText: v.duration?.text || "",
        durationSec: sec,
        views: parseViewCount(viewsPart),
        ago,
        channelName: channelTitle,
        channelAvatar: avatar || undefined,
        isShort: sec > 0 && sec <= 65,
      });
      if (videos.length >= 28) break;
    }

    const data: ChannelProfileData = {
      id: channelId,
      name: channelTitle,
      handle: firstChannel?.subscriber_count?.text?.startsWith("@")
        ? firstChannel.subscriber_count.text
        : "",
      subscribers: subscribers.startsWith("@") ? "" : subscribers,
      description: meta?.description || "",
      avatar,
      banner,
      videos,
    };

    channelCache.set(key, {
      data,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    return NextResponse.json({ channel: data });
  } catch (err) {
    console.error("[/api/channel]", err);
    return NextResponse.json({ channel: null });
  }
}
