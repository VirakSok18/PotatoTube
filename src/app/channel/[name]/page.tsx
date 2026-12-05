"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useTube } from "@/components/TubeContext";
import { VideoCard } from "@/components/VideoCard";
import type { VideoItem } from "@/lib/types";

interface ChannelProfile {
  id: string;
  name: string;
  handle: string;
  subscribers: string;
  description: string;
  avatar: string;
  banner: string;
  videos: VideoItem[];
}

const channelCache = new Map<string, ChannelProfile>();

export default function ChannelPage() {
  const params = useParams<{ name: string }>();
  const channelName = decodeURIComponent(params.name || "");
  const { isChannelSaved, toggleSaveChannel } = useTube();

  const [profile, setProfile] = useState<ChannelProfile | null>(
    () => channelCache.get(channelName.toLowerCase()) || null
  );
  const [loading, setLoading] = useState(
    !channelCache.has(channelName.toLowerCase())
  );
  const [channelTab, setChannelTab] = useState<"videos" | "shorts">("videos");
  const [sortBy, setSortBy] = useState<
    "newest" | "oldest" | "popular" | "least_popular"
  >("newest");
  const [channelQuery, setChannelQuery] = useState("");

  useEffect(() => {
    if (!channelName) return;
    const key = channelName.toLowerCase();
    if (channelCache.has(key)) {
      setProfile(channelCache.get(key) || null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    fetch(`/api/channel?name=${encodeURIComponent(channelName)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data.channel) {
          channelCache.set(key, data.channel);
          setProfile(data.channel);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [channelName]);

  const displayName = profile?.name || channelName;
  const saved = isChannelSaved(displayName);

  useEffect(() => {
    if (displayName) {
      document.title = `${displayName} | PotatoTube`;
    }
    return () => {
      document.title = "PotatoTube";
    };
  }, [displayName]);

  return (
    <div className="space-y-6">
      {/* Banner or Banner Shimmer Skeleton */}
      {loading ? (
        <div className="shimmer h-32 w-full rounded-2xl sm:h-52 sm:rounded-3xl" />
      ) : profile?.banner ? (
        <div className="relative h-32 w-full overflow-hidden rounded-2xl border border-white/10 bg-[#16161c] sm:h-52 sm:rounded-3xl">
          <img
            src={profile.banner}
            alt={displayName}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0a0a0c] via-[#0a0a0c]/50 to-transparent sm:h-24" />
        </div>
      ) : null}

      {/* Channel Header (Mobile-first responsive + Shimmer Avatar while loading) */}
      <section
        className={`relative z-10 flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between ${
          loading || profile?.banner ? "-mt-10 px-2 sm:-mt-14 sm:px-6" : ""
        }`}
      >
        <div className="flex items-end gap-3.5 sm:gap-4">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#141418] text-2xl font-bold text-[#38bdf8] ring-4 ring-[#0a0a0c] shadow-xl sm:h-24 sm:w-24">
            {loading ? (
              <div className="shimmer h-full w-full" />
            ) : profile?.avatar ? (
              <img
                src={profile.avatar}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              displayName.charAt(0).toUpperCase()
            )}
          </div>
          <div className="min-w-0 pb-1">
            {loading ? (
              <div className="space-y-2">
                <div className="shimmer h-6 w-40 rounded sm:w-56" />
                <div className="shimmer h-3.5 w-28 rounded" />
              </div>
            ) : (
              <>
                <h1 className="truncate text-xl font-bold text-white sm:text-3xl">
                  {displayName}
                </h1>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {[
                    profile?.handle,
                    profile?.subscribers,
                    profile ? `${profile.videos.length} recent uploads` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {profile?.description && (
                  <p className="mt-2 line-clamp-2 max-w-2xl text-xs text-zinc-400 hidden sm:block">
                    {profile.description}
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {!loading && (
          <button
            onClick={() =>
              toggleSaveChannel({
                name: displayName,
                avatar: profile?.avatar || undefined,
              })
            }
            className={`h-9 w-full rounded-full px-5 text-xs font-bold transition sm:w-auto ${
              saved
                ? "border border-[#38bdf8]/45 bg-[#38bdf8]/12 text-[#38bdf8] hover:bg-[#38bdf8]/20"
                : "bg-[#38bdf8] text-[#0a0a0c] hover:bg-[#7dd3fc]"
            }`}
          >
            {saved ? "Saved" : "Save"}
          </button>
        )}
      </section>

      {/* Channel Tabs (Videos / Shorts) + Sort Filters + In-Channel Search */}
      {profile && profile.videos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["videos", "Videos"],
                ["shorts", "Shorts"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setChannelTab(id)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  channelTab === id
                    ? "bg-[#38bdf8] text-[#0a0a0c]"
                    : "border border-white/10 bg-white/[0.04] text-zinc-300 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as
                    | "newest"
                    | "oldest"
                    | "popular"
                    | "least_popular"
                )
              }
              aria-label="Sort videos"
              className="h-8 rounded-full border border-white/10 bg-[#141418] px-3 text-xs font-semibold text-zinc-200 outline-none focus:border-[#38bdf8]/60"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="popular">Most Popular</option>
              <option value="least_popular">Least Popular</option>
            </select>
          </div>

          <input
            type="text"
            value={channelQuery}
            onChange={(e) => setChannelQuery(e.target.value)}
            placeholder={`Search ${displayName}...`}
            className="h-8 w-full max-w-xs rounded-full border border-white/10 bg-white/[0.04] px-3.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#38bdf8]/60"
          />
        </div>
      )}

      {/* Channel Uploads */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-2.5">
              <div className="shimmer aspect-video w-full rounded-2xl" />
              <div className="shimmer h-4 w-4/5 rounded" />
              <div className="shimmer h-3 w-1/2 rounded" />
            </div>
          ))}
        </div>
      ) : !profile || profile.videos.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center text-sm text-zinc-400">
          No uploads found for this channel.
        </div>
      ) : (() => {
        const baseList =
          channelTab === "shorts"
            ? profile.videos.filter((v) => v.isShort)
            : profile.videos.filter((v) => !v.isShort);
        const searched = baseList.filter((v) =>
          channelQuery.trim()
            ? v.title.toLowerCase().includes(channelQuery.trim().toLowerCase())
            : true
        );
        const sorted =
          sortBy === "oldest"
            ? [...searched].reverse()
            : sortBy === "popular"
            ? [...searched].sort((a, b) => b.views - a.views)
            : sortBy === "least_popular"
            ? [...searched].sort((a, b) => a.views - b.views)
            : searched;

        if (sorted.length === 0) {
          return (
            <div className="glass-card rounded-3xl p-10 text-center text-sm text-zinc-400">
              No {channelTab} matched your filter.
            </div>
          );
        }

        return (
          <div className="grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {sorted.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        );
      })()}
    </div>
  );
}
