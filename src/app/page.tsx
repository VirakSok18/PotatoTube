"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Clock, Flame, Loader2, Play, Sparkles } from "lucide-react";
import { VideoCard } from "@/components/VideoCard";
import { useTube } from "@/components/TubeContext";
import { formatViews } from "@/lib/format";
import type { VideoItem } from "@/lib/types";

const CATEGORIES = [
  "All",
  "Gaming",
  "Music",
  "Tech",
  "Live",
  "Anime",
  "Sports",
  "Podcasts",
  "News",
  "Learning",
];

type SearchFilter = "all" | "videos" | "shorts" | "under4" | "over20";

interface ChannelResult {
  name: string;
  handle: string;
  avatar: string;
}

// Client-side instant cache so switching Home <-> Shorts <-> Saved is 0ms instant
const clientFeedCache = new Map<
  string,
  {
    videos: VideoItem[];
    channels: ChannelResult[];
    shorts: VideoItem[];
    hasMore: boolean;
  }
>();

function HomeFeedInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const q = searchParams.get("q")?.trim() || "";
  const urlCat = searchParams.get("category")?.trim() || "All";
  const {
    savedChannels,
    algorithmTopics,
    algorithmKeywords,
    watchedIds,
    isChannelSaved,
    toggleSaveChannel,
    toggleWatchLater,
    isWatchLater,
    hiddenVideoIds,
    hiddenChannels,
    dislikedKeywords,
  } = useTube();

  const [category, setCategory] = useState(urlCat);
  const [searchFilter, setSearchFilter] = useState<SearchFilter>("all");
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [channels, setChannels] = useState<ChannelResult[]>([]);
  const [shorts, setShorts] = useState<VideoItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hoveredShortId, setHoveredShortId] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const topicsKey = algorithmTopics.join(",");
  const keywordsKey = algorithmKeywords.join(",");
  const excludeKey = watchedIds.slice(0, 30).join(",");
  const cacheKey = `${q}::${category}`;

  useEffect(() => {
    setCategory(urlCat);
  }, [urlCat]);

  const fetchFeed = useCallback(
    async (targetPage: number, append: boolean) => {
      if (!append) {
        const hit = clientFeedCache.get(cacheKey);
        if (hit) {
          setVideos(hit.videos);
          setChannels(hit.channels || []);
          setShorts(hit.shorts);
          setHasMore(hit.hasMore);
          setLoading(false);
          return;
        }
        setLoading(true);
      } else {
        setLoadingMore(true);
      }

      const params = new URLSearchParams();
      params.set("page", String(targetPage));
      if (q) {
        params.set("q", q);
      } else {
        params.set("category", category);
        if (category === "All") {
          if (topicsKey) params.set("topics", topicsKey);
          if (keywordsKey) params.set("keywords", keywordsKey);
          if (excludeKey) params.set("exclude", excludeKey);
        }
      }

      try {
        const res = await fetch(`/api/feed?${params.toString()}`);
        const data = await res.json();
        const incoming: VideoItem[] = data.videos || [];
        const nextHasMore = Boolean(data.hasMore);
        setHasMore(nextHasMore);

        if (targetPage === 1 && Array.isArray(data.shorts)) {
          setShorts(data.shorts);
        }
        if (targetPage === 1 && Array.isArray(data.channels)) {
          setChannels(data.channels);
        }
        if (append) {
          setVideos((prev) => {
            const seen = new Set(prev.map((v) => v.id));
            const merged = [...prev, ...incoming.filter((v) => !seen.has(v.id))];
            clientFeedCache.set(cacheKey, {
              videos: merged,
              channels,
              shorts,
              hasMore: nextHasMore,
            });
            return merged;
          });
        } else {
          setVideos(incoming);
          clientFeedCache.set(cacheKey, {
            videos: incoming,
            channels: data.channels || [],
            shorts: data.shorts || [],
            hasMore: nextHasMore,
          });
        }
      } catch {
        if (!append) setVideos([]);
        setHasMore(false);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [q, category, topicsKey, cacheKey, shorts]
  );

  useEffect(() => {
    setPage(1);
    setHasMore(true);
    setSearchFilter("all");
    fetchFeed(1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading || loadingMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          const next = page + 1;
          setPage(next);
          fetchFeed(next, true);
        }
      },
      { rootMargin: "500px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, page, fetchFeed]);

  const filteredVideos = useMemo(() => {
    const visible = videos.filter((v) => {
      if (
        hiddenVideoIds.includes(v.id) ||
        hiddenChannels.includes(v.channelName.toLowerCase())
      ) {
        return false;
      }
      if (!q && dislikedKeywords.length > 0) {
        const lowerTitle = v.title.toLowerCase();
        const matches = dislikedKeywords.filter((kw) =>
          lowerTitle.includes(kw)
        ).length;
        if (matches >= 2) return false;
      }
      return true;
    });
    if (!q || searchFilter === "all") return visible;
    if (searchFilter === "shorts") return visible.filter((v) => v.isShort);
    if (searchFilter === "videos") return visible.filter((v) => !v.isShort);
    if (searchFilter === "under4")
      return visible.filter((v) => v.durationSec > 0 && v.durationSec <= 240);
    if (searchFilter === "over20")
      return visible.filter((v) => v.durationSec >= 1200);
    return visible;
  }, [videos, q, searchFilter, hiddenVideoIds, hiddenChannels]);

  // Featured banner ONLY shows a new upload from a Saved Creator (hidden if user has no saved creators)
  const savedChannelSet = useMemo(
    () => new Set(savedChannels.map((c) => c.name.toLowerCase())),
    [savedChannels]
  );
  const heroVideo =
    !q && category === "All" && savedChannels.length > 0
      ? filteredVideos.find((v) =>
          savedChannelSet.has(v.channelName.toLowerCase())
        ) || null
      : null;
  const gridVideos = heroVideo
    ? filteredVideos.filter((v) => v.id !== heroVideo.id)
    : filteredVideos;
  const visibleShorts = useMemo(() => {
    return shorts.filter((s) => {
      if (
        hiddenVideoIds.includes(s.id) ||
        hiddenChannels.includes(s.channelName.toLowerCase())
      ) {
        return false;
      }
      if (dislikedKeywords.length > 0) {
        const lower = s.title.toLowerCase();
        const hits = dislikedKeywords.filter((kw) => lower.includes(kw)).length;
        if (hits >= 2) return false;
      }
      return true;
    });
  }, [shorts, hiddenVideoIds, hiddenChannels, dislikedKeywords]);

  const firstBatch = gridVideos.slice(0, 8);
  const restBatch = gridVideos.slice(8);

  return (
    <div className="space-y-6">
      {q ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-bold text-white">
              Results for{" "}
              <span className="text-[#38bdf8]">&ldquo;{q}&rdquo;</span>
            </h1>
            <span className="text-xs text-zinc-400">
              {filteredVideos.length} videos
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["all", "All"],
                ["videos", "Videos"],
                ["shorts", "Shorts"],
                ["under4", "Under 4 min"],
                ["over20", "Over 20 min"],
              ] as [SearchFilter, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setSearchFilter(id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  searchFilter === id
                    ? "bg-[#38bdf8] text-[#0a0a0c]"
                    : "border border-white/10 bg-white/[0.04] text-zinc-300 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : category !== "All" ? (
        <h1 className="text-lg font-bold text-white">{category}</h1>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="space-y-2.5">
              <div className="shimmer aspect-video w-full rounded-2xl" />
              <div className="shimmer h-4 w-4/5 rounded" />
              <div className="shimmer h-3 w-1/2 rounded" />
            </div>
          ))}
        </div>
      ) : filteredVideos.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center text-sm text-zinc-400">
          No videos found. Try another search or filter.
        </div>
      ) : (
        <>
          {/* Cinematic Featured Hero Spotlight Banner */}
          {heroVideo && (
            <section className="group relative h-[320px] w-full overflow-hidden rounded-3xl border border-white/10 bg-[#121216] shadow-2xl sm:h-[380px]">
              <img
                src={`https://i.ytimg.com/vi/${heroVideo.id}/maxresdefault.jpg`}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = `https://i.ytimg.com/vi/${heroVideo.id}/hqdefault.jpg`;
                }}
                alt={heroVideo.title}
                className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0c] via-[#0a0a0c]/55 to-black/15" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0a0a0c]/90 via-[#0a0a0c]/30 to-transparent" />

              <div className="absolute inset-x-0 bottom-0 flex flex-col justify-end p-6 sm:max-w-2xl sm:p-8">
                <div className="flex items-center gap-2 text-xs text-zinc-300">
                  <span>
                    {[
                      heroVideo.channelName,
                      formatViews(heroVideo.views),
                      heroVideo.ago,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>

                <h1 className="mt-2 line-clamp-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  {heroVideo.title}
                </h1>

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <Link
                    href={`/watch/${heroVideo.id}`}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-[#38bdf8] px-6 text-xs font-bold text-[#0a0a0c] transition hover:bg-[#7dd3fc]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Watch Now
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleWatchLater(heroVideo)}
                    className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold backdrop-blur-xl transition ${
                      isWatchLater(heroVideo.id)
                        ? "border-[#38bdf8]/50 bg-[#38bdf8]/20 text-[#38bdf8]"
                        : "border-white/15 bg-black/45 text-white hover:bg-white/15"
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    {isWatchLater(heroVideo.id) ? "In Watch Later" : "Watch Later"}
                  </button>
                </div>
              </div>
            </section>
          )}
          {/* Matching Channels in Search Results */}
          {q && channels.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {channels.map((ch) => {
                const saved = isChannelSaved(ch.name);
                return (
                  <div
                    key={ch.name}
                    className="glass-card flex items-center justify-between gap-3 rounded-2xl p-3.5"
                  >
                    <Link
                      href={`/channel/${encodeURIComponent(ch.name)}`}
                      className="flex min-w-0 items-center gap-3"
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#38bdf8]/15 text-sm font-bold text-[#38bdf8]">
                        {ch.avatar ? (
                          <img
                            src={ch.avatar}
                            alt={ch.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          ch.name.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-white hover:text-[#38bdf8]">
                          {ch.name}
                        </p>
                        {ch.handle && (
                          <p className="truncate text-xs text-zinc-400">
                            {ch.handle}
                          </p>
                        )}
                      </div>
                    </Link>

                    <button
                      onClick={() =>
                        toggleSaveChannel({
                          name: ch.name,
                          avatar: ch.avatar || undefined,
                        })
                      }
                      className={`h-8 shrink-0 rounded-full px-4 text-xs font-bold transition ${
                        saved
                          ? "border border-[#38bdf8]/45 bg-[#38bdf8]/12 text-[#38bdf8]"
                          : "bg-[#38bdf8] text-[#0a0a0c] hover:bg-[#7dd3fc]"
                      }`}
                    >
                      {saved ? "Saved" : "Save"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {firstBatch.map((video) => (
              <VideoCard key={video.id} video={video} />
            ))}
          </div>

          {!q && category === "All" && visibleShorts.length > 0 && (
            <section className="space-y-3 border-y border-white/[0.06] py-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-white">Shorts</h2>
                <Link
                  href="/shorts"
                  className="text-xs font-semibold text-[#38bdf8] hover:underline"
                >
                  Watch all
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {visibleShorts.slice(0, 6).map((s) => (
                  <div
                    key={s.id}
                    onMouseEnter={() => setHoveredShortId(s.id)}
                    onMouseLeave={() =>
                      setHoveredShortId((cur) => (cur === s.id ? null : cur))
                    }
                    className="group flex flex-col gap-2"
                  >
                    <div className="relative aspect-[9/16] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#16161c] transition-all duration-200 group-hover:ring-1 group-hover:ring-[#38bdf8]/40">
                      <img
                        src={`https://i.ytimg.com/vi/${s.id}/hqdefault.jpg`}
                        alt={s.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                      {hoveredShortId === s.id && (
                        <iframe
                          src={`https://www.youtube-nocookie.com/embed/${s.id}?autoplay=1&mute=1&controls=0&loop=1&playlist=${s.id}&modestbranding=1&rel=0&playsinline=1`}
                          title={s.title}
                          allow="autoplay; encrypted-media"
                          className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
                        />
                      )}
                      <Link
                        href={`/shorts?v=${encodeURIComponent(s.id)}`}
                        aria-label={s.title}
                        className="absolute inset-0 z-10"
                      />
                    </div>
                    <Link
                      href={`/shorts?v=${encodeURIComponent(s.id)}`}
                      className="px-0.5"
                    >
                      <p className="line-clamp-2 text-xs font-semibold leading-snug text-white group-hover:text-[#38bdf8]">
                        {s.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                        {s.channelName}
                      </p>
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          )}

          {restBatch.length > 0 && (
            <div className="grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {restBatch.map((video) => (
                <VideoCard key={video.id} video={video} />
              ))}
            </div>
          )}

          <div ref={sentinelRef} className="flex justify-center py-6">
            {loadingMore && (
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin text-[#38bdf8]" />
                <span>Loading more videos...</span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="h-64" />}>
      <HomeFeedInner />
    </Suspense>
  );
}
