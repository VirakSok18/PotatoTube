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
  const [channelTab, setChannelTab] = useState<"videos" | "shorts" | "popular">(
    "videos"
  );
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
      {/* Real Channel Banner with smooth fade into #0a0a0c */}
      {profile?.banner && (
        <div className="relative h-40 w-full overflow-hidden rounded-3xl border border-white/10 bg-[#16161c] sm:h-52">
          <img
            src={profile.banner}
            alt={displayName}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0a0a0c] via-[#0a0a0c]/50 to-transparent" />
        </div>
      )}

      {/* Channel Header with Overlapping Avatar */}
      <section
        className={`relative z-10 flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-6 ${
          profile?.banner ? "-mt-14 px-4 sm:px-6" : ""
        }`}
      >
        <div className="flex items-end gap-4">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#141418] text-2xl font-bold text-[#38bdf8] ring-4 ring-[#0a0a0c] shadow-xl">
            {profile?.avatar ? (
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
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-white sm:text-3xl">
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
              <p className="mt-2 line-clamp-2 max-w-2xl text-xs text-zinc-400">
                {profile.description}
              </p>
            )}
          </div>
        </div>

        <button
          onClick={() =>
            toggleSaveChannel({
              name: displayName,
              avatar: profile?.avatar || undefined,
            })
          }
          className={`h-9 rounded-full px-5 text-xs font-bold transition ${
            saved
              ? "border border-[#38bdf8]/45 bg-[#38bdf8]/12 text-[#38bdf8] hover:bg-[#38bdf8]/20"
              : "bg-[#38bdf8] text-[#0a0a0c] hover:bg-[#7dd3fc]"
          }`}
        >
          {saved ? "Saved" : "Save"}
        </button>
      </section>

      {/* Channel Tabs (Videos / Popular / Shorts) + In-Channel Search */}
      {profile && profile.videos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {(
              [
                ["videos", "Videos"],
                ["popular", "Popular"],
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
              <div className="aspect-video w-full animate-pulse rounded-2xl bg-white/[0.06]" />
              <div className="h-4 w-4/5 animate-pulse rounded bg-white/[0.06]" />
            </div>
          ))}
        </div>
      ) : !profile || profile.videos.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center text-sm text-zinc-400">
          No uploads found for this channel.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {(channelTab === "popular"
            ? [...profile.videos].sort((a, b) => b.views - a.views)
            : channelTab === "shorts"
            ? profile.videos.filter((v) => v.isShort)
            : profile.videos
          )
            .filter((v) =>
              channelQuery.trim()
                ? v.title
                    .toLowerCase()
                    .includes(channelQuery.trim().toLowerCase())
                : true
            )
            .map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
        </div>
      )}
    </div>
  );
}
