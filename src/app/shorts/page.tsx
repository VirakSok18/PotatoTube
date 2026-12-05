"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  EyeOff,
  Heart,
  Play,
  RefreshCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useTube } from "@/components/TubeContext";
import { formatViews } from "@/lib/format";
import type { VideoItem } from "@/lib/types";

interface CommentItem {
  id: string;
  author: string;
  avatar: string;
  published: string;
  text: string;
  likes: string;
}

const shortMetaCache = new Map<
  string,
  { channelName: string; channelAvatar: string; comments: CommentItem[] }
>();

let cachedShorts: VideoItem[] = [];
let cachedPage = 1;
let cachedIndex = 0;

function ShortsPageInner() {
  const searchParams = useSearchParams();
  const targetVideoId = searchParams.get("v")?.trim() || "";

  const {
    algorithmTopics,
    algorithmKeywords,
    watchedIds,
    isLiked,
    toggleLike,
    isChannelSaved,
    toggleSaveChannel,
    recordWatch,
    hiddenVideoIds,
    hiddenChannels,
    dislikedKeywords,
    hideVideo,
  } = useTube();

  const [shorts, setShorts] = useState<VideoItem[]>(cachedShorts);
  const [index, setIndex] = useState(() =>
    cachedShorts.length > 0
      ? Math.min(cachedIndex + 1, cachedShorts.length - 1)
      : 0
  );
  const [loading, setLoading] = useState(cachedShorts.length === 0);

  useEffect(() => {
    cachedIndex = index;
  }, [index]);
  const [meta, setMeta] = useState<{
    channelName: string;
    channelAvatar: string;
    comments: CommentItem[];
  } | null>(null);
  const [metaLoading, setMetaLoading] = useState(false);
  const wheelLockRef = useRef(0);
  const iframeMapRef = useRef<Map<string, HTMLIFrameElement>>(new Map());
  const mobileIframeMapRef = useRef<Map<string, HTMLIFrameElement>>(new Map());
  const mobileScrollRef = useRef<HTMLDivElement | null>(null);
  const mobileSlideRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const [mobilePaused, setMobilePaused] = useState(false);
  const [mobileMuted, setMobileMuted] = useState(true);
  const fetchingMoreRef = useRef(false);
  const initialTopicsRef = useRef(algorithmTopics.join(","));
  const initialKeywordsRef = useRef(algorithmKeywords.join(","));
  const watchedIdsRef = useRef(watchedIds);
  watchedIdsRef.current = watchedIds;

  const loadPage = useCallback(async (pageNum: number, append: boolean) => {
    if (fetchingMoreRef.current) return;
    fetchingMoreRef.current = true;
    if (!append) setLoading(true);

    try {
      const params = new URLSearchParams();
      params.set("page", String(pageNum));
      if (initialTopicsRef.current) {
        params.set("topics", initialTopicsRef.current);
      }
      if (initialKeywordsRef.current) {
        params.set("keywords", initialKeywordsRef.current);
      }
      if (watchedIdsRef.current.length > 0) {
        params.set("exclude", watchedIdsRef.current.slice(0, 40).join(","));
      }
      const res = await fetch(`/api/shorts?${params.toString()}`);
      const data = await res.json();
      const incoming: VideoItem[] = (data.shorts || []).filter((s: VideoItem) => {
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
      cachedPage = pageNum;

      if (append) {
        setShorts((prev) => {
          const seen = new Set(prev.map((s) => s.id));
          const merged = [...prev, ...incoming.filter((s) => !seen.has(s.id))];
          cachedShorts = merged;
          return merged;
        });
      } else {
        cachedShorts = incoming;
        setShorts(incoming);
      }
    } catch {
      if (!append) setShorts([]);
    } finally {
      fetchingMoreRef.current = false;
      if (!append) setLoading(false);
    }
  }, []);

  // Load initial Shorts once on mount (never re-triggers skeleton when watching updates history!)
  useEffect(() => {
    if (cachedShorts.length === 0) {
      loadPage(1, false);
    }
  }, [loadPage]);

  // Infinite scroll: automatically fetch next page in background when within 4 Shorts of the end
  useEffect(() => {
    if (shorts.length > 0 && index >= shorts.length - 4) {
      loadPage(cachedPage + 1, true);
    }
  }, [index, shorts.length, loadPage]);

  // Jump directly to ?v= Short if opened from Home page Shorts grid
  useEffect(() => {
    if (!targetVideoId || shorts.length === 0) return;
    const foundIdx = shorts.findIndex((s) => s.id === targetVideoId);
    if (foundIdx >= 0) {
      setIndex(foundIdx);
    } else {
      setShorts((prev) => [
        {
          id: targetVideoId,
          title: "Short",
          thumbnail: `https://i.ytimg.com/vi/${targetVideoId}/hqdefault.jpg`,
          durationText: "",
          durationSec: 45,
          views: 0,
          ago: "",
          channelName: "YouTube Shorts",
          isShort: true,
        },
        ...prev,
      ]);
      setIndex(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetVideoId]);

  const current = shorts[index] || null;
  const nextShort = shorts[index + 1] || null;

  // Persist volume & mute changes made inside any Short
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (typeof e.data !== "string") return;
      try {
        const msg = JSON.parse(e.data);
        if (msg?.event === "infoDelivery" && msg.info) {
          if (typeof msg.info.volume === "number") {
            localStorage.setItem(
              "potatotube_volume_v1",
              String(Math.round(msg.info.volume))
            );
          }
          if (typeof msg.info.muted === "boolean") {
            localStorage.setItem(
              "potatotube_muted_v1",
              msg.info.muted ? "1" : "0"
            );
          }
        }
      } catch {}
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Instantly play active preloaded iframe with saved volume/mute and pause inactive ones
  useEffect(() => {
    if (!current) return;
    let savedVol = 100;
    let savedMuted = false;
    try {
      const v = Number(localStorage.getItem("potatotube_volume_v1"));
      if (Number.isFinite(v) && v >= 0 && v <= 100) savedVol = v;
      savedMuted = localStorage.getItem("potatotube_muted_v1") === "1";
    } catch {}

    iframeMapRef.current.forEach((iframe, id) => {
      const win = iframe?.contentWindow;
      if (!win) return;
      if (id === current.id) {
        win.postMessage(JSON.stringify({ event: "listening", id: 3 }), "*");
        win.postMessage(
          JSON.stringify({ event: "command", func: "setVolume", args: [savedVol] }),
          "*"
        );
        win.postMessage(
          JSON.stringify({
            event: "command",
            func: savedMuted ? "mute" : "unMute",
            args: [],
          }),
          "*"
        );
        win.postMessage(
          JSON.stringify({ event: "command", func: "playVideo", args: [] }),
          "*"
        );
      } else {
        win.postMessage(
          JSON.stringify({ event: "command", func: "pauseVideo", args: [] }),
          "*"
        );
      }
    });

    // Also sync mobile iframes: immediately play active slide and pause others
    mobileIframeMapRef.current.forEach((iframe, id) => {
      const win = iframe?.contentWindow;
      if (!win) return;
      if (id === current.id) {
        win.postMessage(JSON.stringify({ event: "listening", id: 4 }), "*");
        win.postMessage(
          JSON.stringify({
            event: "command",
            func: mobileMuted ? "mute" : "unMute",
            args: [],
          }),
          "*"
        );
        win.postMessage(
          JSON.stringify({ event: "command", func: "playVideo", args: [] }),
          "*"
        );
      } else {
        win.postMessage(
          JSON.stringify({ event: "command", func: "pauseVideo", args: [] }),
          "*"
        );
      }
    });
    setMobilePaused(false);

    // Prefetch next 2 Shorts' creator info + comments so right panel is 0ms instant too
    [shorts[index + 1], shorts[index + 2]].forEach((upcoming) => {
      if (!upcoming || shortMetaCache.has(upcoming.id)) return;
      fetch(`/api/comments?id=${encodeURIComponent(upcoming.id)}`)
        .then((r) => r.json())
        .then((data) => {
          shortMetaCache.set(upcoming.id, {
            channelName: data.channelName || upcoming.channelName,
            channelAvatar: data.channelAvatar || upcoming.channelAvatar || "",
            comments: data.comments || [],
          });
        })
        .catch(() => {});
    });
  }, [current, index, shorts, mobileMuted]);

  // Observe mobile vertical scroll-snap slides to update active index as user physically swipes
  useEffect(() => {
    const container = mobileScrollRef.current;
    if (!container || shorts.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idx = Number((entry.target as HTMLElement).dataset.index);
            if (Number.isFinite(idx)) {
              setIndex(idx);
            }
          }
        }
      },
      { root: container, threshold: 0.6 }
    );

    mobileSlideRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [shorts.length]);

  useEffect(() => {
    if (!current) return;
    recordWatch(current);

    const hit = shortMetaCache.get(current.id);
    if (hit) {
      setMeta(hit);
      setMetaLoading(false);
      return;
    }

    let cancelled = false;
    setMeta(null);
    setMetaLoading(true);

    fetch(`/api/comments?id=${encodeURIComponent(current.id)}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const resolved = {
          channelName: data.channelName || current.channelName,
          channelAvatar: data.channelAvatar || current.channelAvatar || "",
          comments: data.comments || [],
        };
        shortMetaCache.set(current.id, resolved);
        setMeta(resolved);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setMetaLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        setIndex((i) => Math.min(shorts.length - 1, i + 1));
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shorts.length]);

  const handleWheel = (e: React.WheelEvent) => {
    const now = Date.now();
    if (now - wheelLockRef.current < 420) return;
    if (e.deltaY > 25) {
      wheelLockRef.current = now;
      setIndex((i) => Math.min(shorts.length - 1, i + 1));
    } else if (e.deltaY < -25) {
      wheelLockRef.current = now;
      setIndex((i) => Math.max(0, i - 1));
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[84vh] items-center justify-center gap-6">
        <div className="shimmer aspect-[9/16] h-[84vh] max-h-[820px] rounded-3xl" />
        <div className="hidden w-64 space-y-3 md:block">
          <div className="flex gap-2.5">
            <div className="shimmer h-10 w-10 rounded-full" />
            <div className="shimmer h-10 w-10 rounded-full" />
            <div className="shimmer h-10 w-10 rounded-full" />
          </div>
          <div className="shimmer h-4 w-3/4 rounded" />
          <div className="shimmer h-3 w-1/2 rounded" />
        </div>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="glass-card mx-auto max-w-md rounded-3xl p-10 text-center text-sm text-zinc-400">
        No Shorts loaded right now. Try refreshing.
      </div>
    );
  }

  const displayChannel =
    meta?.channelName && meta.channelName !== "YouTube Shorts"
      ? meta.channelName
      : current.channelName;
  const displayAvatar = meta?.channelAvatar || current.channelAvatar || "";
  const comments = meta?.comments || [];

  const liked = isLiked(current.id);
  const saved = isChannelSaved(displayChannel);

  // Keep prev, current, and next 2 Shorts mounted simultaneously for 0ms instant switching
  const windowSlots = shorts.slice(Math.max(0, index - 1), index + 3);

  const toggleMobilePlayPause = (videoId: string) => {
    const win = mobileIframeMapRef.current.get(videoId)?.contentWindow;
    if (!win) return;
    if (mobilePaused) {
      win.postMessage(
        JSON.stringify({ event: "command", func: "playVideo", args: [] }),
        "*"
      );
      setMobilePaused(false);
    } else {
      win.postMessage(
        JSON.stringify({ event: "command", func: "pauseVideo", args: [] }),
        "*"
      );
      setMobilePaused(true);
    }
  };

  const toggleMobileMute = (videoId: string) => {
    const nextMuted = !mobileMuted;
    setMobileMuted(nextMuted);
    const win = mobileIframeMapRef.current.get(videoId)?.contentWindow;
    if (win) {
      win.postMessage(
        JSON.stringify({
          event: "command",
          func: nextMuted ? "mute" : "unMute",
          args: [],
        }),
        "*"
      );
      if (!nextMuted) {
        win.postMessage(
          JSON.stringify({ event: "command", func: "playVideo", args: [] }),
          "*"
        );
      }
    }
  };

  const scrollToMobileSlide = (targetIdx: number) => {
    const el = mobileSlideRefs.current.get(targetIdx);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <>
      {/* Mobile-only Full-Bleed Physical Vertical Scroll-Snap Shorts Feed */}
      <div
        ref={mobileScrollRef}
        className="fixed inset-x-0 bottom-[4.75rem] top-0 z-30 snap-y snap-mandatory overflow-y-scroll overscroll-y-contain bg-black md:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {shorts.map((item, i) => {
          const isActive = i === index;
          const shouldMountIframe = Math.abs(i - index) <= 2;
          const cachedMeta = shortMetaCache.get(item.id);
          const slideChannel =
            (isActive ? displayChannel : cachedMeta?.channelName) ||
            item.channelName;
          const slideAvatar =
            (isActive ? displayAvatar : cachedMeta?.channelAvatar) ||
            item.channelAvatar ||
            "";
          const slideLiked = isLiked(item.id);
          const slideSaved = isChannelSaved(slideChannel);

          return (
            <div
              key={item.id}
              data-index={i}
              ref={(el) => {
                if (el) mobileSlideRefs.current.set(i, el);
                else mobileSlideRefs.current.delete(i);
              }}
              className="relative h-full w-full shrink-0 snap-start snap-always overflow-hidden bg-black"
            >
              {/* Thumbnail backdrop while iframe initializes */}
              <img
                src={item.thumbnail}
                alt={item.title}
                className="absolute inset-0 h-full w-full object-cover"
              />

              {shouldMountIframe && (
                <iframe
                  ref={(el) => {
                    if (el) mobileIframeMapRef.current.set(item.id, el);
                    else mobileIframeMapRef.current.delete(item.id);
                  }}
                  onLoad={() => {
                    const win = mobileIframeMapRef.current.get(item.id)?.contentWindow;
                    if (!win) return;
                    if (i === index) {
                      win.postMessage(
                        JSON.stringify({
                          event: "command",
                          func: mobileMuted ? "mute" : "unMute",
                          args: [],
                        }),
                        "*"
                      );
                      win.postMessage(
                        JSON.stringify({ event: "command", func: "playVideo", args: [] }),
                        "*"
                      );
                    } else {
                      win.postMessage(
                        JSON.stringify({ event: "command", func: "pauseVideo", args: [] }),
                        "*"
                      );
                    }
                  }}
                  src={`https://www.youtube-nocookie.com/embed/${item.id}?autoplay=${
                    isActive ? 1 : 0
                  }&mute=1&playsinline=1&controls=0&loop=1&playlist=${
                    item.id
                  }&rel=0&modestbranding=1&enablejsapi=1`}
                  title={item.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                />
              )}

              {/* Transparent gesture/tap layer so touch swipes physically scroll the feed instead of being captured by iframe */}
              <div
                onClick={() => isActive && toggleMobilePlayPause(item.id)}
                className="absolute inset-0 z-10 flex items-center justify-center"
              >
                {isActive && mobilePaused && (
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md">
                    <Play className="ml-1 h-8 w-8 fill-current" />
                  </div>
                )}
              </div>

              {/* Bottom gradient scrim for crisp overlaid text */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-44 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

              {/* Bottom-left overlaid Channel Name, Save pill, and Title ON the video */}
              <div className="absolute bottom-4 left-3.5 right-16 z-20 space-y-1.5">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/channel/${encodeURIComponent(slideChannel)}`}
                    className="truncate text-sm font-bold text-white drop-shadow"
                  >
                    @{slideChannel.replace(/^@/, "")}
                  </Link>
                  <button
                    onClick={() =>
                      toggleSaveChannel({
                        name: slideChannel,
                        url: item.channelUrl,
                        avatar: slideAvatar || undefined,
                      })
                    }
                    className={`h-6 shrink-0 rounded-full px-2.5 text-[11px] font-bold transition ${
                      slideSaved
                        ? "border border-white/30 bg-white/15 text-white backdrop-blur-md"
                        : "bg-white text-black"
                    }`}
                  >
                    {slideSaved ? "Saved" : "Save"}
                  </button>
                </div>
                <p className="line-clamp-2 text-xs leading-snug text-zinc-100 drop-shadow">
                  {item.title}
                </p>
              </div>

              {/* Bottom-right overlaid vertical action rail ON the video */}
              <div className="absolute bottom-4 right-3 z-20 flex flex-col items-center gap-3.5">
                <Link
                  href={`/channel/${encodeURIComponent(slideChannel)}`}
                  className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-white/85 bg-[#141418] text-xs font-bold text-[#38bdf8] shadow-lg"
                >
                  {slideAvatar ? (
                    <img
                      src={slideAvatar}
                      alt={slideChannel}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    slideChannel.charAt(0).toUpperCase()
                  )}
                </Link>

                <button
                  onClick={() => toggleMobileMute(item.id)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white backdrop-blur-xl"
                  title={mobileMuted ? "Unmute" : "Mute"}
                >
                  {mobileMuted ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>

                <button
                  onClick={() => toggleLike(item)}
                  className={`flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-xl transition ${
                    slideLiked
                      ? "border-rose-500/60 bg-rose-500/30 text-rose-400"
                      : "border-white/20 bg-black/55 text-white"
                  }`}
                  title="Like"
                >
                  <Heart className={`h-4 w-4 ${slideLiked ? "fill-current" : ""}`} />
                </button>

                <button
                  onClick={() => {
                    hideVideo(item.id, item.title);
                    if (i + 1 < shorts.length) {
                      scrollToMobileSlide(i + 1);
                    }
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/55 text-zinc-200 backdrop-blur-xl"
                  title="Not interested"
                >
                  <EyeOff className="h-4 w-4" />
                </button>

                <button
                  onClick={() => {
                    cachedShorts = [];
                    cachedIndex = 0;
                    setIndex(0);
                    loadPage(cachedPage + 1, false);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/55 text-zinc-200 backdrop-blur-xl"
                  title="Fresh Shorts"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Shorts View */}
      <div
        onWheel={handleWheel}
        className="hidden min-h-[82vh] items-center justify-center gap-6 md:flex"
      >
        {/* Big Clean 9:16 Video Player with Zero-Remount Preloaded Pool */}
        <div className="relative aspect-[9/16] h-[84vh] max-h-[820px] w-auto overflow-hidden rounded-3xl border border-white/12 bg-black shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
          {windowSlots.map((item) => {
            const isActive = item.id === current.id;
            return (
              <iframe
                key={item.id}
                ref={(el) => {
                  if (el) iframeMapRef.current.set(item.id, el);
                  else iframeMapRef.current.delete(item.id);
                }}
                onLoad={() => {
                  if (item.id === current.id) {
                    const win = iframeMapRef.current.get(item.id)?.contentWindow;
                    win?.postMessage(
                      JSON.stringify({ event: "command", func: "unMute", args: [] }),
                      "*"
                    );
                    win?.postMessage(
                      JSON.stringify({ event: "command", func: "playVideo", args: [] }),
                      "*"
                    );
                  }
                }}
                src={`https://www.youtube-nocookie.com/embed/${item.id}?autoplay=0&mute=1&loop=1&playlist=${item.id}&rel=0&modestbranding=1&enablejsapi=1`}
                title={item.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className={`absolute inset-0 h-full w-full transition-opacity duration-150 ${
                  isActive
                    ? "z-10 opacity-100"
                    : "pointer-events-none z-0 opacity-0"
                }`}
              />
            );
          })}
        </div>

      {/* Desktop Right Controls + Clean Creator Info */}
      <div className="hidden flex-col items-start gap-6 md:flex">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white transition hover:bg-white/15 disabled:opacity-25"
            title="Previous (Up Arrow)"
          >
            <ChevronUp className="h-5 w-5" />
          </button>

          <button
            onClick={() => setIndex((i) => Math.min(shorts.length - 1, i + 1))}
            disabled={index >= shorts.length - 1}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white transition hover:bg-white/15 disabled:opacity-25"
            title="Next (Down Arrow)"
          >
            <ChevronDown className="h-5 w-5" />
          </button>

          <button
            onClick={() => toggleLike(current)}
            className={`flex h-10 w-10 items-center justify-center rounded-full border transition ${
              liked
                ? "border-rose-500/50 bg-rose-500/20 text-rose-400"
                : "border-white/12 bg-white/[0.06] text-white hover:bg-white/15"
            }`}
            title={liked ? "Liked" : "Like"}
          >
            <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} />
          </button>

          <button
            onClick={() => {
              hideVideo(current.id, current.title);
              setIndex((i) => Math.min(shorts.length - 1, i + 1));
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-zinc-300 transition hover:border-rose-500/50 hover:bg-rose-500/20 hover:text-rose-400"
            title="Not interested — show less like this"
          >
            <EyeOff className="h-4 w-4" />
          </button>

          <button
            onClick={() => {
              cachedShorts = [];
              cachedIndex = 0;
              setIndex(0);
              loadPage(cachedPage + 1, false);
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-zinc-300 transition hover:border-[#38bdf8]/50 hover:bg-[#38bdf8]/15 hover:text-[#38bdf8]"
            title="Load fresh Shorts batch"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        <div className="hidden h-[72vh] w-80 flex-col gap-4 md:flex">
          <div className="space-y-3 border-b border-white/[0.08] pb-4">
            <div className="flex items-center justify-between gap-2">
              <Link
                href={`/channel/${encodeURIComponent(displayChannel)}`}
                className="group flex min-w-0 items-center gap-2.5"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#38bdf8]/15 text-xs font-bold text-[#38bdf8]">
                  {displayAvatar ? (
                    <img
                      src={displayAvatar}
                      alt={displayChannel}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    displayChannel.charAt(0).toUpperCase()
                  )}
                </div>
                <span className="truncate text-xs font-bold text-white group-hover:text-[#38bdf8]">
                  {displayChannel}
                </span>
              </Link>

              <button
                onClick={() =>
                  toggleSaveChannel({
                    name: displayChannel,
                    url: current.channelUrl,
                    avatar: displayAvatar || undefined,
                  })
                }
                className={`h-7 shrink-0 rounded-full px-3 text-[11px] font-bold transition ${
                  saved
                    ? "border border-[#38bdf8]/45 bg-[#38bdf8]/12 text-[#38bdf8]"
                    : "bg-[#38bdf8] text-[#0a0a0c] hover:bg-[#7dd3fc]"
                }`}
              >
                {saved ? "Saved" : "Save"}
              </button>
            </div>

            <p className="text-sm font-semibold leading-snug text-white">
              {current.title}
            </p>

            {(current.views > 0 || current.ago) && (
              <p className="text-xs text-zinc-400">
                {[formatViews(current.views), current.ago]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>

          {/* Scrollable Short Comments */}
          <div
            onWheel={(e) => e.stopPropagation()}
            className="flex-1 space-y-3 overflow-y-auto pr-1"
          >
            <p className="text-xs font-bold text-zinc-300">
              Comments {comments.length > 0 ? `(${comments.length})` : ""}
            </p>
            {metaLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="flex gap-2.5">
                    <div className="shimmer h-7 w-7 shrink-0 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <div className="shimmer h-2.5 w-24 rounded" />
                      <div className="shimmer h-2.5 w-full rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : comments.length === 0 ? (
              <p className="text-xs text-zinc-500">No comments available.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {comments.slice(0, 20).map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5 py-2.5 first:pt-0">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10 text-[10px] font-bold text-zinc-300">
                      {c.avatar ? (
                        <img
                          src={c.avatar}
                          alt={c.author}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        c.author.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-bold text-white">
                        {c.author}
                      </p>
                      <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-zinc-300">
                        {c.text}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      </div>
    </>
  );
}

export default function ShortsPage() {
  return (
    <Suspense fallback={<div className="h-[84vh]" />}>
      <ShortsPageInner />
    </Suspense>
  );
}
