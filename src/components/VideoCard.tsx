"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, Clock, EyeOff, Link2, MoreVertical } from "lucide-react";
import type { VideoItem } from "@/lib/types";
import { formatViews } from "@/lib/format";
import { prefetchVideoData } from "@/lib/prefetch";
import { useTube } from "@/components/TubeContext";

const AVATAR_COLORS = [
  "bg-sky-500/20 text-sky-300",
  "bg-emerald-500/20 text-emerald-300",
  "bg-violet-500/20 text-violet-300",
  "bg-amber-500/20 text-amber-300",
  "bg-rose-500/20 text-rose-300",
  "bg-cyan-500/20 text-cyan-300",
];

function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export function VideoCard({ video }: { video: VideoItem }) {
  const router = useRouter();
  const {
    isWatchLater,
    toggleWatchLater,
    isChannelSaved,
    toggleSaveChannel,
    getProgress,
    hideVideo,
    showToast,
  } = useTube();

  const savedLater = isWatchLater(video.id);
  const channelSaved = isChannelSaved(video.channelName);
  const progress = getProgress(video.id);

  const [imgSrc, setImgSrc] = useState(
    `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`
  );
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [menuOpen]);

  const handleMouseEnter = () => {
    router.prefetch(`/watch/${video.id}`);
    prefetchVideoData(video.id);
    hoverTimerRef.current = setTimeout(() => {
      setShowPreview(true);
    }, 550);
  };

  const handleMouseLeave = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setShowPreview(false);
  };

  const progressPct =
    progress && (progress.durationSec > 0 || video.durationSec > 0)
      ? Math.min(
          100,
          Math.round(
            (progress.timeSec / (progress.durationSec || video.durationSec)) *
              100
          )
        )
      : 0;
  const isWatched = progressPct >= 85;

  return (
    <div
      className={`group relative flex flex-col gap-3 transition-transform duration-200 ${
        menuOpen ? "z-50" : "z-0 hover:-translate-y-0.5"
      }`}
    >
      <div
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[#16161c] ring-1 ring-white/[0.06] transition-all duration-200 group-hover:ring-[#38bdf8]/40 group-hover:shadow-[0_14px_34px_rgba(0,0,0,0.6)]"
      >
        <img
          src={imgSrc}
          alt={video.title}
          loading="lazy"
          onError={() =>
            setImgSrc(`https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`)
          }
          className={`h-full w-full object-cover transition duration-300 group-hover:scale-[1.03] ${
            isWatched ? "opacity-75" : ""
          }`}
        />

        {showPreview && (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&playsinline=1&start=${
              progress?.timeSec || 0
            }`}
            title={video.title}
            allow="autoplay; encrypted-media"
            className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
          />
        )}

        <Link
          href={`/watch/${video.id}`}
          aria-label={video.title}
          className="absolute inset-0 z-[8]"
        />

        {/* Subtle Watched Badge */}
        {isWatched && !showPreview && (
          <span className="pointer-events-none absolute left-2 top-2 z-10 rounded-md bg-black/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-200 backdrop-blur">
            Watched
          </span>
        )}

        {video.durationText && !showPreview && (
          <span className="pointer-events-none absolute bottom-2 right-2 z-10 rounded-md bg-black/85 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
            {video.durationText}
          </span>
        )}

        {/* Watch Progress Bar */}
        {progressPct > 2 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-1 bg-white/20">
            <div
              className="h-full bg-[#38bdf8]"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>

      {/* Avatar + Meta + Clean ⋯ Menu */}
      <div className="relative flex items-start gap-3 px-0.5">
        <Link
          href={`/channel/${encodeURIComponent(video.channelName)}`}
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold ${getAvatarColor(
            video.channelName
          )}`}
        >
          {video.channelAvatar && !avatarFailed ? (
            <img
              src={video.channelAvatar}
              alt={video.channelName}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setAvatarFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            video.channelName.charAt(0).toUpperCase()
          )}
        </Link>

        <div className="min-w-0 flex-1">
          <Link
            href={`/watch/${video.id}`}
            className="line-clamp-2 text-[15px] font-semibold leading-snug text-white transition group-hover:text-[#38bdf8]"
          >
            {video.title}
          </Link>

          <Link
            href={`/channel/${encodeURIComponent(video.channelName)}`}
            className="mt-1 block w-fit truncate text-xs font-medium text-zinc-400 hover:text-white"
          >
            {video.channelName}
          </Link>

          <p className="text-xs text-zinc-500">
            {[formatViews(video.views), video.ago].filter(Boolean).join(" · ")}
          </p>
        </div>

        {/* Clean YouTube-style ⋯ Menu */}
        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((o) => !o);
            }}
            aria-label="More options"
            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 opacity-60 transition hover:bg-white/10 hover:text-white group-hover:opacity-100 focus:opacity-100"
          >
            <MoreVertical className="h-4 w-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-8 z-30 w-48 overflow-hidden rounded-2xl border border-white/12 bg-[#141418]/98 py-1.5 text-xs shadow-2xl backdrop-blur-2xl">
              <button
                type="button"
                onClick={() => {
                  toggleWatchLater(video);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-zinc-200 transition hover:bg-white/10 hover:text-white"
              >
                <Clock className="h-3.5 w-3.5 text-[#38bdf8]" />
                <span>
                  {savedLater ? "Remove Watch Later" : "Watch Later"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  toggleSaveChannel({
                    name: video.channelName,
                    url: video.channelUrl,
                    avatar: video.channelAvatar,
                  });
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-zinc-200 transition hover:bg-white/10 hover:text-white"
              >
                <Bookmark className="h-3.5 w-3.5 text-[#38bdf8]" />
                <span>{channelSaved ? "Unsave Channel" : "Save Channel"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  try {
                    navigator.clipboard.writeText(
                      `${window.location.origin}/watch/${video.id}`
                    );
                    showToast("Video link copied");
                  } catch {}
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-zinc-200 transition hover:bg-white/10 hover:text-white"
              >
                <Link2 className="h-3.5 w-3.5 text-zinc-400" />
                <span>Copy Link</span>
              </button>

              <div className="my-1 h-px bg-white/[0.08]" />

              <button
                type="button"
                onClick={() => {
                  hideVideo(video.id, video.title);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-rose-400 transition hover:bg-rose-500/15"
              >
                <EyeOff className="h-3.5 w-3.5" />
                <span>Not Interested</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
