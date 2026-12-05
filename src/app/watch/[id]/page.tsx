"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Check, Clock, Heart, Share2, SkipForward, Sparkles } from "lucide-react";
import { useTube } from "@/components/TubeContext";
import { formatViews } from "@/lib/format";
import { getPrefetchedVideo } from "@/lib/prefetch";
import type { SponsorSegment, VideoItem } from "@/lib/types";

interface CommentItem {
  id: string;
  author: string;
  avatar: string;
  published: string;
  text: string;
  likes: string;
}

export default function WatchPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const videoId = params.id;

  const {
    isLiked,
    toggleLike,
    isWatchLater,
    toggleWatchLater,
    isChannelSaved,
    toggleSaveChannel,
    recordWatch,
    saveProgress,
    getProgress,
    setActiveVideo,
    playerIframeRef,
    hiddenVideoIds,
    hiddenChannels,
  } = useTube();

  const iframeRef = playerIframeRef;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const isPlayingRef = useRef(true);
  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);
  const lastSavedSecRef = useRef(0);
  const volumeRef = useRef(100);
  const mutedRef = useRef(false);
  const [startAtSec] = useState(() => {
    const saved = getProgress(videoId);
    if (!saved || saved.timeSec < 5) return 0;
    if (saved.durationSec > 0 && saved.timeSec >= saved.durationSec - 10) {
      return 0;
    }
    return saved.timeSec;
  });

  const [video, setVideo] = useState<VideoItem | null>(null);
  const [related, setRelated] = useState<VideoItem[]>([]);
  const [segments, setSegments] = useState<SponsorSegment[]>([]);
  const [channelAvatar, setChannelAvatar] = useState("");
  const [resolvedChannelName, setResolvedChannelName] = useState("");
  const [hoveredUpNextId, setHoveredUpNextId] = useState<string | null>(null);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentQuery, setCommentQuery] = useState("");
  const [visibleComments, setVisibleComments] = useState(15);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [descExpanded, setDescExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [autoplayNext, setAutoplayNext] = useState(true);
  const [ambientOn, setAmbientOn] = useState(true);
  const [skipNotice, setSkipNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem("potatotube_ambient_v1") === "0") {
        setAmbientOn(false);
      }
    } catch {}
  }, []);

  // Dynamic browser tab title for the currently playing video
  useEffect(() => {
    if (video?.title) {
      document.title = `${video.title} | PotatoTube`;
    }
    return () => {
      document.title = "PotatoTube";
    };
  }, [video?.title]);

  const segmentsRef = useRef<SponsorSegment[]>([]);
  const relatedRef = useRef<VideoItem[]>([]);
  const autoplayRef = useRef(true);
  const lastSkippedAtRef = useRef(-1);

  useEffect(() => {
    segmentsRef.current = segments;
  }, [segments]);

  useEffect(() => {
    relatedRef.current = related;
  }, [related]);

  useEffect(() => {
    autoplayRef.current = autoplayNext;
  }, [autoplayNext]);

  // Listen to YouTube iframe infoDelivery so Left/Right seek & Up/Down volume stay in sync
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (typeof e.data !== "string") return;
      try {
        const msg = JSON.parse(e.data);
        if (msg?.event === "infoDelivery" && msg.info) {
          if (typeof msg.info.currentTime === "number") {
            const t = msg.info.currentTime;
            currentTimeRef.current = t;
            if (Math.abs(t - lastSavedSecRef.current) >= 3) {
              lastSavedSecRef.current = t;
              saveProgress(videoId, t, durationRef.current);
            }
            // Real SponsorBlock auto-skip
            for (const seg of segmentsRef.current) {
              const [start, end] = seg.segment || [0, 0];
              if (
                t >= start &&
                t < end - 0.5 &&
                Math.abs(lastSkippedAtRef.current - start) > 2
              ) {
                lastSkippedAtRef.current = start;
                iframeRef.current?.contentWindow?.postMessage(
                  JSON.stringify({
                    event: "command",
                    func: "seekTo",
                    args: [end, true],
                  }),
                  "*"
                );
                setSkipNotice(`Skipped ${seg.category || "sponsor"} segment`);
                setTimeout(() => setSkipNotice(null), 2600);
                break;
              }
            }
          }
          if (typeof msg.info.duration === "number" && msg.info.duration > 0) {
            durationRef.current = msg.info.duration;
          }
          if (typeof msg.info.volume === "number") {
            volumeRef.current = msg.info.volume;
          }
          if (typeof msg.info.muted === "boolean") {
            mutedRef.current = msg.info.muted;
          }
          if (typeof msg.info.playerState === "number") {
            isPlayingRef.current = msg.info.playerState === 1;
            // Autoplay Next when video ends (playerState === 0)
            if (
              msg.info.playerState === 0 &&
              autoplayRef.current &&
              relatedRef.current.length > 0
            ) {
              router.push(`/watch/${relatedRef.current[0].id}`);
            }
          }
        }
      } catch {}
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Keyboard shortcuts: Space (play/pause), Left/Right (-5s/+5s), Up/Down (volume +/-5%), M (mute)
  useEffect(() => {
    const sendCmd = (func: string, args: unknown[] = []) => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage(JSON.stringify({ event: "command", func, args }), "*");
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      if (isInput) return;

      if (e.code === "Space" || e.key.toLowerCase() === "k") {
        e.preventDefault();
        const next = !isPlayingRef.current;
        sendCmd(next ? "playVideo" : "pauseVideo");
        isPlayingRef.current = next;
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        const nextTime = currentTimeRef.current + 5;
        currentTimeRef.current = nextTime;
        sendCmd("seekTo", [nextTime, true]);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const nextTime = Math.max(0, currentTimeRef.current - 5);
        currentTimeRef.current = nextTime;
        sendCmd("seekTo", [nextTime, true]);
      } else if (e.key.toLowerCase() === "l") {
        e.preventDefault();
        const nextTime = currentTimeRef.current + 10;
        currentTimeRef.current = nextTime;
        sendCmd("seekTo", [nextTime, true]);
      } else if (e.key.toLowerCase() === "j") {
        e.preventDefault();
        const nextTime = Math.max(0, currentTimeRef.current - 10);
        currentTimeRef.current = nextTime;
        sendCmd("seekTo", [nextTime, true]);
      } else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        if (!document.fullscreenElement) {
          stageRef.current?.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const nextVol = Math.min(100, volumeRef.current + 5);
        volumeRef.current = nextVol;
        if (mutedRef.current) {
          mutedRef.current = false;
          sendCmd("unMute");
        }
        sendCmd("setVolume", [nextVol]);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        const nextVol = Math.max(0, volumeRef.current - 5);
        volumeRef.current = nextVol;
        sendCmd("setVolume", [nextVol]);
      } else if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        const nextMuted = !mutedRef.current;
        mutedRef.current = nextMuted;
        sendCmd(nextMuted ? "mute" : "unMute");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!videoId) return;
    let cancelled = false;
    isPlayingRef.current = true;

    const pre = getPrefetchedVideo(videoId);
    if (pre?.video) {
      setVideo(pre.video);
      setRelated(pre.related || []);
      setSegments(pre.segments || []);
      setActiveVideo(pre.video);
      recordWatch(pre.video);
      setLoading(false);
    } else {
      setActiveVideo({
        id: videoId,
        title: "Loading...",
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        durationText: "",
        durationSec: 0,
        views: 0,
        ago: "",
        channelName: "YouTube",
      });
      setLoading(true);
    }

    if (pre?.comments) {
      setChannelAvatar(pre.channelAvatar || "");
      setResolvedChannelName(pre.channelName || "");
      setComments(pre.comments);
      setCommentsLoading(false);
    } else {
      setCommentsLoading(true);
      setChannelAvatar("");
      setResolvedChannelName("");
      setComments([]);
    }

    setDescExpanded(false);
    setAvatarBroken(false);
    setVisibleComments(15);

    if (!pre?.video) {
      Promise.all([
        fetch(`/api/video?id=${encodeURIComponent(videoId)}`).then((r) =>
          r.json()
        ),
        fetch(`/api/sponsorblock?id=${encodeURIComponent(videoId)}`)
          .then((r) => r.json())
          .catch(() => ({ segments: [] })),
      ])
        .then(([vidData, sbData]) => {
          if (cancelled) return;
          setVideo(vidData.video || null);
          setRelated(vidData.related || []);
          setSegments(sbData.segments || []);
          if (vidData.video) {
            recordWatch(vidData.video);
            setActiveVideo(vidData.video);
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }

    if (!pre?.comments) {
      fetch(`/api/comments?id=${encodeURIComponent(videoId)}`)
        .then((r) => r.json())
        .then((data) => {
          if (cancelled) return;
          setChannelAvatar(data.channelAvatar || "");
          if (data.channelName) setResolvedChannelName(data.channelName);
          setComments(data.comments || []);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setCommentsLoading(false);
        });
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  const effectiveChannelName =
    video && video.channelName !== "YouTube"
      ? video.channelName
      : resolvedChannelName || video?.channelName || "YouTube";

  const liked = video ? isLiked(video.id) : false;
  const savedLater = video ? isWatchLater(video.id) : false;
  const channelSaved = video ? isChannelSaved(effectiveChannelName) : false;

  const seekToSeconds = (sec: number) => {
    currentTimeRef.current = sec;
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func: "seekTo", args: [sec, true] }),
      "*"
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const renderWithTimestamps = (text: string) => {
    const parts = text.split(/(\b\d{1,2}:\d{2}(?::\d{2})?\b)/g);
    return parts.map((part, i) => {
      if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(part)) {
        const nums = part.split(":").map(Number);
        const secs =
          nums.length === 3
            ? nums[0] * 3600 + nums[1] * 60 + nums[2]
            : nums[0] * 60 + nums[1];
        return (
          <button
            key={i}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              seekToSeconds(secs);
            }}
            className="font-mono font-semibold text-[#38bdf8] hover:underline"
          >
            {part}
          </button>
        );
      }
      return <React.Fragment key={i}>{part}</React.Fragment>;
    });
  };

  const handleShare = () => {
    try {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <div className="space-y-6">
      {/* Default Theater Cinema Stage — edge-to-edge 16:9 on mobile, full h-[84vh] on desktop */}
      <div
        ref={stageRef}
        className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#0a0a0c] shadow-2xl sm:rounded-3xl md:aspect-auto md:h-[84vh]"
      >
        {ambientOn && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden opacity-35 blur-[90px] saturate-150"
          >
            <img
              src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
              alt=""
              className="h-full w-full scale-125 object-cover"
            />
          </div>
        )}

        {/* Seamless docking slot for the single persistent iframe (zero reload when minimizing/expanding) */}
        <div
          id="potatotube-stage-slot"
          className="relative z-10 aspect-video h-full max-w-full overflow-hidden bg-black/60 shadow-2xl"
        />

        {/* SponsorBlock skip toast */}
        {skipNotice && (
          <div className="pointer-events-none absolute left-1/2 top-4 z-30 -translate-x-1/2 rounded-full border border-emerald-400/40 bg-black/80 px-4 py-1.5 text-xs font-semibold text-emerald-300 backdrop-blur-xl">
            {skipNotice}
          </div>
        )}

        {/* Individual floating icon controls on the right side of the cinema stage */}
        {video && (
          <div className="absolute right-4 top-1/2 z-20 hidden -translate-y-1/2 flex-col gap-3 md:flex">
            <button
              onClick={() => toggleLike(video)}
              title={liked ? "Liked" : "Like"}
              className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-xl transition ${
                liked
                  ? "border-rose-500/50 bg-rose-500/20 text-rose-400"
                  : "border-white/15 bg-black/55 text-zinc-200 hover:bg-white/15 hover:text-white"
              }`}
            >
              <Heart className={`h-5 w-5 ${liked ? "fill-current" : ""}`} />
            </button>

            <button
              onClick={() => toggleWatchLater(video)}
              title={savedLater ? "In Watch Later" : "Watch Later"}
              className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-xl transition ${
                savedLater
                  ? "border-[#38bdf8]/50 bg-[#38bdf8]/20 text-[#38bdf8]"
                  : "border-white/15 bg-black/55 text-zinc-200 hover:bg-white/15 hover:text-white"
              }`}
            >
              <Clock className="h-5 w-5" />
            </button>

            <button
              onClick={handleShare}
              title={copied ? "Link Copied" : "Share"}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-zinc-200 backdrop-blur-xl transition hover:bg-white/15 hover:text-white"
            >
              {copied ? (
                <Check className="h-5 w-5 text-emerald-400" />
              ) : (
                <Share2 className="h-5 w-5" />
              )}
            </button>

            <button
              onClick={() => setAutoplayNext((a) => !a)}
              title={autoplayNext ? "Autoplay Next: ON" : "Autoplay Next: OFF"}
              className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-xl transition ${
                autoplayNext
                  ? "border-[#38bdf8]/50 bg-[#38bdf8]/20 text-[#38bdf8]"
                  : "border-white/15 bg-black/55 text-zinc-400 hover:bg-white/15 hover:text-white"
              }`}
            >
              <SkipForward className="h-5 w-5" />
            </button>

            <button
              onClick={() => {
                setAmbientOn((prev) => {
                  const next = !prev;
                  try {
                    localStorage.setItem(
                      "potatotube_ambient_v1",
                      next ? "1" : "0"
                    );
                  } catch {}
                  return next;
                });
              }}
              title={ambientOn ? "Ambient Glow: ON" : "Ambient Glow: OFF (OLED Black)"}
              className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-xl transition ${
                ambientOn
                  ? "border-[#38bdf8]/50 bg-[#38bdf8]/20 text-[#38bdf8]"
                  : "border-white/15 bg-black/55 text-zinc-400 hover:bg-white/15 hover:text-white"
              }`}
            >
              <Sparkles className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Clean 3-Column Split Below Video: Creator/About | Comments | Up Next */}
      <div className="grid gap-8 px-1 lg:grid-cols-[310px_1fr] xl:grid-cols-[310px_1fr_320px] 2xl:grid-cols-[340px_1fr_350px]">
        {/* Left Column: Title, Views/Date, Creator, About */}
        <div className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          {loading && !video ? (
            <div className="space-y-3">
              <div className="h-6 w-3/4 animate-pulse rounded bg-white/10" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-white/5" />
            </div>
          ) : video ? (
            <>
              <div className="space-y-4">
                <div>
                  <h1 className="text-lg font-bold leading-snug tracking-tight text-white sm:text-xl">
                    {video.title}
                  </h1>
                  <p className="mt-1 text-xs text-zinc-400">
                    {[formatViews(video.views), video.ago]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>

                {/* Creator Row */}
                <div className="flex items-center justify-between gap-3">
                  <Link
                    href={`/channel/${encodeURIComponent(effectiveChannelName)}`}
                    className="group flex min-w-0 items-center gap-3"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#38bdf8]/15 text-sm font-bold text-[#38bdf8]">
                      {commentsLoading && !channelAvatar ? (
                        <div className="shimmer h-full w-full" />
                      ) : channelAvatar && !avatarBroken ? (
                        <img
                          src={channelAvatar}
                          alt={effectiveChannelName}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarBroken(true)}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        effectiveChannelName.charAt(0).toUpperCase()
                      )}
                    </div>
                    <span className="truncate text-sm font-bold text-white transition group-hover:text-[#38bdf8]">
                      {effectiveChannelName}
                    </span>
                  </Link>

                  <button
                    onClick={() =>
                      toggleSaveChannel({
                        name: effectiveChannelName,
                        url: video.channelUrl,
                        avatar: channelAvatar || undefined,
                      })
                    }
                    className={`h-8 shrink-0 rounded-full px-4 text-xs font-bold transition ${
                      channelSaved
                        ? "border border-[#38bdf8]/45 bg-[#38bdf8]/12 text-[#38bdf8] hover:bg-[#38bdf8]/20"
                        : "bg-[#38bdf8] text-[#0a0a0c] hover:bg-[#7dd3fc]"
                    }`}
                  >
                    {channelSaved ? "Saved" : "Save"}
                  </button>
                </div>

                {/* Mobile-only individual icon buttons */}
                <div className="flex items-center gap-2.5 md:hidden">
                  <button
                    onClick={() => toggleLike(video)}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                      liked
                        ? "border-rose-500/50 bg-rose-500/20 text-rose-400"
                        : "border-white/12 bg-white/[0.06] text-zinc-200"
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} />
                  </button>
                  <button
                    onClick={() => toggleWatchLater(video)}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                      savedLater
                        ? "border-[#38bdf8]/50 bg-[#38bdf8]/20 text-[#38bdf8]"
                        : "border-white/12 bg-white/[0.06] text-zinc-200"
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                  </button>
                  <button
                    onClick={handleShare}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-zinc-200"
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Share2 className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {segments.length > 0 && (
                  <p className="text-xs text-emerald-400/90">
                    SponsorBlock · {segments.length} sponsor{" "}
                    {segments.length === 1 ? "segment" : "segments"} detected
                  </p>
                )}
              </div>

              {/* Clean Description Block */}
              {video.description && (
                <div className="border-t border-white/[0.08] pt-4">
                  <p className="mb-2 text-xs font-semibold text-zinc-300">
                    About
                  </p>
                  <div
                    onClick={() => setDescExpanded((e) => !e)}
                    className="cursor-pointer text-xs leading-relaxed text-zinc-400"
                  >
                    <p
                      className={`whitespace-pre-line ${
                        descExpanded ? "" : "line-clamp-5"
                      }`}
                    >
                      {renderWithTimestamps(video.description)}
                    </p>
                    <span className="mt-2 inline-block font-semibold text-[#38bdf8]">
                      {descExpanded ? "Show less" : "Show more"}
                    </span>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Right Column: Clean Open Comments Feed */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
            <div className="flex items-baseline gap-2">
              <h2 className="text-sm font-bold text-white">Comments</h2>
              {comments.length > 0 && (
                <span className="text-xs text-zinc-500">
                  {comments.length}
                </span>
              )}
            </div>
            {comments.length > 0 && (
              <input
                type="text"
                value={commentQuery}
                onChange={(e) => setCommentQuery(e.target.value)}
                placeholder="Search comments..."
                className="h-7 w-44 rounded-full border border-white/10 bg-white/[0.04] px-3 text-[11px] text-white placeholder-zinc-500 outline-none focus:border-[#38bdf8]/60"
              />
            )}
          </div>

          {commentsLoading ? (
            <div className="space-y-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex gap-3">
                  <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-white/10" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-32 animate-pulse rounded bg-white/10" />
                    <div className="h-3 w-full animate-pulse rounded bg-white/5" />
                  </div>
                </div>
              ))}
            </div>
          ) : comments.length === 0 ? (
            <p className="py-8 text-xs text-zinc-500">
              Comments are unavailable for this video.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {comments
                .filter((c) =>
                  commentQuery.trim()
                    ? c.text
                        .toLowerCase()
                        .includes(commentQuery.trim().toLowerCase()) ||
                      c.author
                        .toLowerCase()
                        .includes(commentQuery.trim().toLowerCase())
                    : true
                )
                .slice(0, visibleComments)
                .map((c) => (
                <div key={c.id} className="flex items-start gap-3.5 py-4 first:pt-1">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10 text-xs font-bold text-zinc-300">
                    {c.avatar ? (
                      <img
                        src={c.avatar}
                        alt={c.author}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      c.author.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-bold text-white">
                        {c.author}
                      </span>
                      {c.published && (
                        <span className="text-[11px] text-zinc-500">
                          {c.published}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-zinc-300">
                      {renderWithTimestamps(c.text)}
                    </p>
                    {c.likes && (
                      <p className="mt-1.5 text-[11px] text-zinc-500">
                        {c.likes} likes
                      </p>
                    )}
                  </div>
                </div>
              ))}

              {visibleComments < comments.length && (
                <div className="pt-4">
                  <button
                    onClick={() => setVisibleComments((n) => n + 15)}
                    className="w-full rounded-full bg-white/[0.05] py-2.5 text-xs font-semibold text-[#38bdf8] transition hover:bg-white/[0.1]"
                  >
                    Load more comments ({comments.length - visibleComments} more)
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right Column: Up Next */}
        <aside className="space-y-4">
          <div className="border-b border-white/[0.08] pb-3">
            <h2 className="text-sm font-bold text-white">Up Next</h2>
          </div>
          <div className="space-y-3">
            {related
              .filter(
                (item) =>
                  !hiddenVideoIds.includes(item.id) &&
                  !hiddenChannels.includes(item.channelName.toLowerCase())
              )
              .map((item) => (
              <div
                key={item.id}
                onMouseEnter={() => setHoveredUpNextId(item.id)}
                onMouseLeave={() =>
                  setHoveredUpNextId((cur) => (cur === item.id ? null : cur))
                }
                className="group relative flex gap-3 rounded-2xl p-1 transition hover:bg-white/[0.04]"
              >
                <div className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-xl bg-[#16161c]">
                  <img
                    src={`https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  {hoveredUpNextId === item.id && (
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${item.id}?autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&playsinline=1`}
                      title={item.title}
                      allow="autoplay; encrypted-media"
                      className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
                    />
                  )}
                  {item.durationText && hoveredUpNextId !== item.id && (
                    <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 font-mono text-[10px] text-white">
                      {item.durationText}
                    </span>
                  )}
                  <Link
                    href={`/watch/${item.id}`}
                    aria-label={item.title}
                    className="absolute inset-0 z-10"
                  />
                </div>
                <Link href={`/watch/${item.id}`} className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-xs font-semibold leading-snug text-white group-hover:text-[#38bdf8]">
                    {item.title}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-zinc-400">
                    {item.channelName}
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    {[formatViews(item.views), item.ago]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </Link>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
