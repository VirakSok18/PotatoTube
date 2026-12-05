"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Bookmark,
  Clock,
  Heart,
  History,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useTube } from "@/components/TubeContext";
import { VideoCard } from "@/components/VideoCard";
import type { VideoItem } from "@/lib/types";

type SavedTab = "channels" | "history" | "liked" | "watch_later";

function SavedPageInner() {
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab") as SavedTab | null;

  const {
    savedChannels,
    history,
    liked,
    watchLater,
    toggleSaveChannel,
    removeFromHistory,
    clearHistory,
  } = useTube();

  const [tab, setTab] = useState<SavedTab>(urlTab || "channels");
  const [historyQuery, setHistoryQuery] = useState("");
  const [subFeed, setSubFeed] = useState<VideoItem[]>([]);
  const [channelAvatars, setChannelAvatars] = useState<Record<string, string>>({});
  const [feedLoading, setFeedLoading] = useState(false);

  useEffect(() => {
    if (
      urlTab === "channels" ||
      urlTab === "history" ||
      urlTab === "liked" ||
      urlTab === "watch_later"
    ) {
      setTab(urlTab);
    }
  }, [urlTab]);

  // Load REAL latest uploads directly from each Saved Channel (via /api/channel)
  const channelsKey = savedChannels.map((c) => c.name).join(",");
  useEffect(() => {
    if (tab !== "channels" || savedChannels.length === 0) {
      setSubFeed([]);
      return;
    }
    let cancelled = false;
    setFeedLoading(true);
    Promise.all(
      savedChannels.map((ch, idx) =>
        fetch(`/api/channel?name=${encodeURIComponent(ch.name)}`)
          .then((r) => r.json())
          .then((d) => ({
            name: ch.name,
            avatar: (d?.channel?.avatar || "") as string,
            videos: idx < 6 ? ((d?.channel?.videos || []) as VideoItem[]) : [],
          }))
          .catch(() => ({ name: ch.name, avatar: "", videos: [] as VideoItem[] }))
      )
    )
      .then((results) => {
        if (cancelled) return;
        const avatarMap: Record<string, string> = {};
        for (const r of results) {
          if (r.avatar) avatarMap[r.name] = r.avatar;
        }
        setChannelAvatars((prev) => ({ ...prev, ...avatarMap }));

        const batches = results.map((r) => r.videos).filter((b) => b.length > 0);
        // Interleave newest uploads across all your saved channels
        const merged: VideoItem[] = [];
        const seen = new Set<string>();
        const maxLen = Math.max(...batches.map((b) => b.length), 0);
        for (let i = 0; i < maxLen; i++) {
          for (const batch of batches) {
            const v = batch[i];
            if (!v || seen.has(v.id)) continue;
            seen.add(v.id);
            merged.push(v);
            if (merged.length >= 28) break;
          }
          if (merged.length >= 28) break;
        }
        setSubFeed(merged);
      })
      .finally(() => {
        if (!cancelled) setFeedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, channelsKey, savedChannels]);

  const handleExport = () => {
    const payload = {
      savedChannels,
      history,
      liked,
      watchLater,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "potatotube-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.savedChannels)) {
          localStorage.setItem(
            "potatotube_saved_channels_v1",
            JSON.stringify(parsed.savedChannels)
          );
        }
        if (Array.isArray(parsed.history)) {
          localStorage.setItem(
            "potatotube_history_v1",
            JSON.stringify(parsed.history)
          );
        }
        if (Array.isArray(parsed.liked)) {
          localStorage.setItem(
            "potatotube_liked_v1",
            JSON.stringify(parsed.liked)
          );
        }
        if (Array.isArray(parsed.watchLater)) {
          localStorage.setItem(
            "potatotube_watch_later_v1",
            JSON.stringify(parsed.watchLater)
          );
        }
        window.location.reload();
      } catch {}
    };
    reader.readAsText(file);
  };

  const tabs: {
    id: SavedTab;
    label: string;
    count: number;
    icon: React.ElementType;
  }[] = [
    {
      id: "channels",
      label: "Saved Channels",
      count: savedChannels.length,
      icon: Users,
    },
    { id: "history", label: "History", count: history.length, icon: History },
    { id: "liked", label: "Liked", count: liked.length, icon: Heart },
    {
      id: "watch_later",
      label: "Watch Later",
      count: watchLater.length,
      icon: Clock,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-[#38bdf8] text-[#0a0a0c]"
                    : "border border-white/10 bg-white/[0.04] text-zinc-300 hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                <span className="opacity-75">({t.count})</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {tab === "history" && history.length > 0 && (
            <button
              onClick={clearHistory}
              className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-400 hover:border-rose-500/40 hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear History
            </button>
          )}
        </div>
      </div>

      {tab === "channels" &&
        (savedChannels.length === 0 ? (
          <div className="glass-card rounded-3xl p-12 text-center text-sm text-zinc-400">
            No saved channels yet. Click{" "}
            <span className="font-semibold text-white">Save</span> on any video
            or channel page to follow them here.
          </div>
        ) : (
          <div className="space-y-8">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {savedChannels.map((ch) => {
                const avatarUrl = ch.avatar || channelAvatars[ch.name];
                return (
                <div
                  key={ch.name}
                  className="glass-card flex items-center justify-between gap-3 rounded-2xl p-4"
                >
                  <Link
                    href={`/channel/${encodeURIComponent(ch.name)}`}
                    className="flex min-w-0 items-center gap-3"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#38bdf8]/15 text-sm font-bold text-[#38bdf8]">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={ch.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : feedLoading ? (
                        <div className="shimmer h-full w-full rounded-full" />
                      ) : (
                        ch.name.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white hover:text-[#38bdf8]">
                        {ch.name}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        View channel uploads
                      </p>
                    </div>
                  </Link>

                  <button
                    onClick={() =>
                      toggleSaveChannel({ name: ch.name, url: ch.url })
                    }
                    className="flex shrink-0 items-center gap-1 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-rose-500/40 hover:text-rose-400"
                  >
                    <Bookmark className="h-3.5 w-3.5 fill-current text-[#38bdf8]" />
                    Saved
                  </button>
                </div>
                );
              })}
            </div>

            {/* Latest from your Saved Channels */}
            <div className="space-y-4">
              <h2 className="text-base font-bold text-white">
                Latest from Saved Channels
              </h2>
              {feedLoading ? (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="space-y-2.5">
                      <div className="shimmer aspect-video w-full rounded-2xl" />
                      <div className="shimmer h-4 w-4/5 rounded" />
                      <div className="shimmer h-3 w-1/2 rounded" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                  {subFeed.map((v) => (
                    <VideoCard key={v.id} video={v} />
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

      {tab === "history" &&
        (history.length === 0 ? (
          <div className="glass-card rounded-3xl p-12 text-center text-sm text-zinc-400">
            Your watch history is empty.
          </div>
        ) : (() => {
          const filtered = history.filter((v) =>
            historyQuery.trim()
              ? v.title
                  .toLowerCase()
                  .includes(historyQuery.trim().toLowerCase()) ||
                v.channelName
                  .toLowerCase()
                  .includes(historyQuery.trim().toLowerCase())
              : true
          );
          const videoHistory = filtered.filter((v) => !v.isShort);
          const shortsHistory = filtered.filter((v) => v.isShort);

          return (
            <div className="space-y-8">
              <input
                type="text"
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                placeholder="Search watch history..."
                className="h-9 w-full max-w-sm rounded-full border border-white/10 bg-white/[0.04] px-4 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#38bdf8]/60"
              />

              {/* Videos History */}
              {videoHistory.length > 0 && (
                <section className="space-y-4">
                  <h2 className="text-sm font-bold text-white">
                    Videos ({videoHistory.length})
                  </h2>
                  <div className="max-h-[65vh] overflow-y-auto pr-1">
                    <div className="grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                    {videoHistory.map((v) => (
                      <div key={v.id} className="group/hist relative">
                        <VideoCard video={v} />
                        <button
                          type="button"
                          onClick={() => removeFromHistory(v.id)}
                          title="Remove from history"
                          className="absolute left-2 top-2 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-black/80 text-zinc-200 opacity-0 backdrop-blur transition hover:bg-rose-500 hover:text-white group-hover/hist:opacity-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    </div>
                  </div>
                </section>
              )}

              {/* Shorts History */}
              {shortsHistory.length > 0 && (
                <section className="space-y-4 border-t border-white/[0.06] pt-6">
                  <h2 className="text-sm font-bold text-white">
                    Shorts ({shortsHistory.length})
                  </h2>
                  <div className="max-h-[55vh] overflow-y-auto pr-1">
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                    {shortsHistory.map((s) => (
                      <div key={s.id} className="group/hist relative flex flex-col gap-2">
                        <div className="relative aspect-[9/16] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#16161c]">
                          <Link
                            href={`/shorts?v=${encodeURIComponent(s.id)}`}
                            className="block h-full w-full"
                          >
                            <img
                              src={`https://i.ytimg.com/vi/${s.id}/hqdefault.jpg`}
                              alt={s.title}
                              loading="lazy"
                              className="h-full w-full object-cover transition duration-300 group-hover/hist:scale-105"
                            />
                          </Link>
                          <button
                            type="button"
                            onClick={() => removeFromHistory(s.id)}
                            title="Remove from history"
                            className="absolute left-2 top-2 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-black/80 text-zinc-200 opacity-0 backdrop-blur transition hover:bg-rose-500 hover:text-white group-hover/hist:opacity-100"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <Link
                          href={`/shorts?v=${encodeURIComponent(s.id)}`}
                          className="px-0.5"
                        >
                          <p className="line-clamp-2 text-xs font-semibold leading-snug text-white hover:text-[#38bdf8]">
                            {s.title}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                            {s.channelName}
                          </p>
                        </Link>
                      </div>
                    ))}
                    </div>
                  </div>
                </section>
              )}
            </div>
          );
        })())}

      {tab === "liked" &&
        (liked.length === 0 ? (
          <div className="glass-card rounded-3xl p-12 text-center text-sm text-zinc-400">
            No liked videos yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {liked.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        ))}

      {tab === "watch_later" &&
        (watchLater.length === 0 ? (
          <div className="glass-card rounded-3xl p-12 text-center text-sm text-zinc-400">
            No Watch Later videos yet. Hover any video thumbnail and click the
            clock icon.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {watchLater.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        ))}
    </div>
  );
}

export default function SavedPage() {
  return (
    <Suspense fallback={<div className="h-64" />}>
      <SavedPageInner />
    </Suspense>
  );
}
