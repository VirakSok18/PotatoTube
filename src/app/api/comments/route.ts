import { NextRequest, NextResponse } from "next/server";
import { Innertube } from "youtubei.js";

export interface CommentItem {
  id: string;
  author: string;
  avatar: string;
  published: string;
  text: string;
  likes: string;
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

function normalizeUrl(url?: string): string {
  if (!url) return "";
  if (url.startsWith("//")) return `https:${url}`;
  return url;
}

const commentsCache = new Map<
  string,
  {
    channelName: string;
    channelAvatar: string;
    comments: CommentItem[];
    expiresAt: number;
  }
>();

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim() || "";
  if (!id) {
    return NextResponse.json({
      channelName: "",
      channelAvatar: "",
      comments: [],
    });
  }

  const cached = commentsCache.get(id);
  if (cached && Date.now() < cached.expiresAt) {
    return NextResponse.json({
      channelName: cached.channelName,
      channelAvatar: cached.channelAvatar,
      comments: cached.comments,
    });
  }

  try {
    const yt = await getInnertube();
    const [infoRes, commentsRes] = await Promise.all([
      yt.getInfo(id).catch(() => null),
      yt.getComments(id).catch(() => null),
    ]);

    const rawInfo = infoRes as unknown as {
      basic_info?: {
        author?: string;
        channel_id?: string;
      };
      secondary_info?: {
        owner?: {
          author?: {
            name?: string;
            thumbnails?: Array<{ url?: string }>;
          };
        };
      };
    } | null;

    const channelName =
      rawInfo?.secondary_info?.owner?.author?.name ||
      rawInfo?.basic_info?.author ||
      "";
    let channelAvatar = normalizeUrl(
      rawInfo?.secondary_info?.owner?.author?.thumbnails?.[0]?.url
    );

    // Fallback for YouTube Collab videos where secondary_info.owner is missing thumbnails
    if (!channelAvatar && rawInfo?.basic_info?.channel_id) {
      try {
        const ch = await yt.getChannel(rawInfo.basic_info.channel_id);
        const meta = ch.metadata as unknown as {
          avatar?: Array<{ url?: string }>;
        };
        channelAvatar = normalizeUrl(meta?.avatar?.[0]?.url);
      } catch {}
    }

    const extractThreads = (res: unknown): CommentItem[] => {
      const rawThreads = (
        res as {
          contents?: Array<{
            comment?: {
              comment_id?: string;
              author?: {
                name?: string;
                thumbnails?: Array<{ url?: string }>;
              };
              published_time?: string;
              content?: { text?: string };
              like_count?: string;
            };
          }>;
        } | null
      )?.contents;

      const list: CommentItem[] = [];
      for (const thread of rawThreads || []) {
        const c = thread?.comment;
        if (!c?.content?.text) continue;
        list.push({
          id: c.comment_id || `${Math.random().toString(36).slice(2)}`,
          author: c.author?.name || "YouTube User",
          avatar: normalizeUrl(c.author?.thumbnails?.[0]?.url),
          published: c.published_time || "",
          text: c.content.text,
          likes: c.like_count || "",
        });
      }
      return list;
    };

    const comments: CommentItem[] = extractThreads(commentsRes);

    // Fetch one extra continuation page so users can scroll through 40+ comments
    try {
      const cont = commentsRes as unknown as {
        has_continuation?: boolean;
        getContinuation?: () => Promise<unknown>;
      } | null;
      if (cont?.has_continuation && cont.getContinuation) {
        const page2 = await cont.getContinuation();
        comments.push(...extractThreads(page2));
      }
    } catch {
      // ignore continuation errors
    }

    const deduped = Array.from(
      new Map(comments.map((c) => [c.id, c])).values()
    ).slice(0, 60);

    commentsCache.set(id, {
      channelName,
      channelAvatar,
      comments: deduped,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    return NextResponse.json({ channelName, channelAvatar, comments: deduped });
  } catch (err) {
    console.error("[/api/comments]", err);
    return NextResponse.json({
      channelName: "",
      channelAvatar: "",
      comments: [],
    });
  }
}
