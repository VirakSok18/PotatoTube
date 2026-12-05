import type { SponsorSegment, VideoItem } from "@/lib/types";

export interface PrefetchedVideoBundle {
  video: VideoItem | null;
  related: VideoItem[];
  segments: SponsorSegment[];
  channelName: string;
  channelAvatar: string;
  comments: Array<{
    id: string;
    author: string;
    avatar: string;
    published: string;
    text: string;
    likes: string;
  }>;
}

const cache = new Map<string, Partial<PrefetchedVideoBundle>>();
const inFlight = new Set<string>();

export function getPrefetchedVideo(
  videoId: string
): Partial<PrefetchedVideoBundle> | null {
  return cache.get(videoId) || null;
}

export function prefetchVideoData(videoId: string): void {
  if (!videoId || inFlight.has(videoId) || cache.has(videoId)) return;
  inFlight.add(videoId);

  const entry: Partial<PrefetchedVideoBundle> = {};
  cache.set(videoId, entry);

  Promise.all([
    fetch(`/api/video?id=${encodeURIComponent(videoId)}`)
      .then((r) => r.json())
      .then((d) => {
        entry.video = d.video || null;
        entry.related = d.related || [];
      })
      .catch(() => {}),
    fetch(`/api/sponsorblock?id=${encodeURIComponent(videoId)}`)
      .then((r) => r.json())
      .then((d) => {
        entry.segments = d.segments || [];
      })
      .catch(() => {}),
    fetch(`/api/comments?id=${encodeURIComponent(videoId)}`)
      .then((r) => r.json())
      .then((d) => {
        entry.channelName = d.channelName || "";
        entry.channelAvatar = d.channelAvatar || "";
        entry.comments = d.comments || [];
      })
      .catch(() => {}),
  ]).finally(() => {
    inFlight.delete(videoId);
  });
}
