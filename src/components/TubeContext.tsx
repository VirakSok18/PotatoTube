"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { SavedChannel, VideoItem } from "@/lib/types";

const SAVED_CHANNELS_KEY = "potatotube_saved_channels_v1";
const HISTORY_KEY = "potatotube_history_v1";
const LIKED_KEY = "potatotube_liked_v1";
const WATCH_LATER_KEY = "potatotube_watch_later_v1";
const PROGRESS_KEY = "potatotube_progress_v1";
const HIDDEN_VIDEOS_KEY = "potatotube_hidden_videos_v1";
const HIDDEN_CHANNELS_KEY = "potatotube_hidden_channels_v1";
const DISLIKED_KEYWORDS_KEY = "potatotube_disliked_keywords_v1";

export interface WatchProgress {
  timeSec: number;
  durationSec: number;
}

interface TubeContextValue {
  savedChannels: SavedChannel[];
  history: VideoItem[];
  liked: VideoItem[];
  watchLater: VideoItem[];
  progressMap: Record<string, WatchProgress>;
  saveProgress: (videoId: string, timeSec: number, durationSec: number) => void;
  getProgress: (videoId: string) => WatchProgress | null;
  activeVideo: VideoItem | null;
  setActiveVideo: (video: VideoItem | null) => void;
  closeMiniPlayer: () => void;
  isChannelSaved: (channelName: string) => boolean;
  toggleSaveChannel: (channel: { name: string; url?: string; avatar?: string }) => void;
  isLiked: (videoId: string) => boolean;
  toggleLike: (video: VideoItem) => void;
  isWatchLater: (videoId: string) => boolean;
  toggleWatchLater: (video: VideoItem) => void;
  recordWatch: (video: VideoItem) => void;
  removeFromHistory: (videoId: string) => void;
  clearHistory: () => void;
  hiddenVideoIds: string[];
  hiddenChannels: string[];
  dislikedKeywords: string[];
  hideVideo: (videoId: string, title?: string) => void;
  hideChannel: (channelName: string) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  showToast: (message: string) => void;
  playerIframeRef: React.RefObject<HTMLIFrameElement | null>;
  algorithmTopics: string[];
  algorithmKeywords: string[];
  watchedIds: string[];
}

const TubeContext = createContext<TubeContextValue | null>(null);

export function TubeProvider({ children }: { children: React.ReactNode }) {
  const [savedChannels, setSavedChannels] = useState<SavedChannel[]>([]);
  const [history, setHistory] = useState<VideoItem[]>([]);
  const [liked, setLiked] = useState<VideoItem[]>([]);
  const [watchLater, setWatchLater] = useState<VideoItem[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, WatchProgress>>({});
  const [hiddenVideoIds, setHiddenVideoIds] = useState<string[]>([]);
  const [hiddenChannels, setHiddenChannels] = useState<string[]>([]);
  const [dislikedKeywords, setDislikedKeywords] = useState<string[]>([]);
  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeMiniPlayer = () => setActiveVideo(null);
  const playerIframeRef = React.useRef<HTMLIFrameElement | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2200);
  };

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("potatotube_sidebar_collapsed", next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    try {
      const sc = localStorage.getItem(SAVED_CHANNELS_KEY);
      if (sc) setSavedChannels(JSON.parse(sc));
      const h = localStorage.getItem(HISTORY_KEY);
      if (h) setHistory(JSON.parse(h));
      const l = localStorage.getItem(LIKED_KEY);
      if (l) setLiked(JSON.parse(l));
      const wl = localStorage.getItem(WATCH_LATER_KEY);
      if (wl) setWatchLater(JSON.parse(wl));
      const p = localStorage.getItem(PROGRESS_KEY);
      if (p) setProgressMap(JSON.parse(p));
      const hv = localStorage.getItem(HIDDEN_VIDEOS_KEY);
      if (hv) setHiddenVideoIds(JSON.parse(hv));
      const hc = localStorage.getItem(HIDDEN_CHANNELS_KEY);
      if (hc) setHiddenChannels(JSON.parse(hc));
      const dk = localStorage.getItem(DISLIKED_KEYWORDS_KEY);
      if (dk) setDislikedKeywords(JSON.parse(dk));
      if (localStorage.getItem("potatotube_sidebar_collapsed") === "1") {
        setSidebarCollapsed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const saveProgress = (videoId: string, timeSec: number, durationSec: number) => {
    if (!videoId || timeSec < 2) return;
    setProgressMap((prev) => {
      const next = {
        ...prev,
        [videoId]: {
          timeSec: Math.floor(timeSec),
          durationSec: Math.floor(durationSec || prev[videoId]?.durationSec || 0),
        },
      };
      try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const getProgress = (videoId: string): WatchProgress | null => {
    return progressMap[videoId] || null;
  };

  // Auto-backfill missing avatars for previously saved channels
  useEffect(() => {
    const missing = savedChannels.filter((c) => !c.avatar);
    if (missing.length === 0) return;
    let cancelled = false;

    Promise.all(
      missing.slice(0, 6).map(async (ch) => {
        try {
          const res = await fetch(
            `/api/channel?name=${encodeURIComponent(ch.name)}`
          );
          const data = await res.json();
          return { name: ch.name, avatar: data?.channel?.avatar || "" };
        } catch {
          return { name: ch.name, avatar: "" };
        }
      })
    ).then((results) => {
      if (cancelled) return;
      const map = new Map(
        results.filter((r) => r.avatar).map((r) => [r.name.toLowerCase(), r.avatar])
      );
      if (map.size === 0) return;
      setSavedChannels((prev) => {
        const next = prev.map((c) => {
          const found = map.get(c.name.toLowerCase());
          return found && !c.avatar ? { ...c, avatar: found } : c;
        });
        try {
          localStorage.setItem(SAVED_CHANNELS_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedChannels.length]);

  const isChannelSaved = (channelName: string) =>
    savedChannels.some(
      (c) => c.name.toLowerCase() === channelName.toLowerCase()
    );

  const toggleSaveChannel = (channel: {
    name: string;
    url?: string;
    avatar?: string;
  }) => {
    setSavedChannels((prev) => {
      const exists = prev.some(
        (c) => c.name.toLowerCase() === channel.name.toLowerCase()
      );
      const next = exists
        ? prev.filter(
            (c) => c.name.toLowerCase() !== channel.name.toLowerCase()
          )
        : [
            {
              name: channel.name,
              url: channel.url,
              avatar: channel.avatar,
              savedAt: Date.now(),
            },
            ...prev,
          ];
      try {
        localStorage.setItem(SAVED_CHANNELS_KEY, JSON.stringify(next));
      } catch {}
      showToast(exists ? `Removed ${channel.name}` : `Saved ${channel.name}`);
      return next;
    });
  };

  const isLiked = (videoId: string) => liked.some((v) => v.id === videoId);

  const toggleLike = (video: VideoItem) => {
    setLiked((prev) => {
      const exists = prev.some((v) => v.id === video.id);
      const next = exists
        ? prev.filter((v) => v.id !== video.id)
        : [video, ...prev].slice(0, 150);
      try {
        localStorage.setItem(LIKED_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const isWatchLater = (videoId: string) =>
    watchLater.some((v) => v.id === videoId);

  const toggleWatchLater = (video: VideoItem) => {
    setWatchLater((prev) => {
      const exists = prev.some((v) => v.id === video.id);
      const next = exists
        ? prev.filter((v) => v.id !== video.id)
        : [video, ...prev].slice(0, 150);
      try {
        localStorage.setItem(WATCH_LATER_KEY, JSON.stringify(next));
      } catch {}
      showToast(exists ? "Removed from Watch Later" : "Added to Watch Later");
      return next;
    });
  };

  const recordWatch = (video: VideoItem) => {
    setHistory((prev) => {
      const filtered = prev.filter((v) => v.id !== video.id);
      const next = [video, ...filtered].slice(0, 500);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const removeFromHistory = (videoId: string) => {
    setHistory((prev) => {
      const next = prev.filter((v) => v.id !== videoId);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const hideVideo = (videoId: string, title?: string) => {
    setHiddenVideoIds((prev) => {
      if (prev.includes(videoId)) return prev;
      const next = [videoId, ...prev].slice(0, 300);
      try {
        localStorage.setItem(HIDDEN_VIDEOS_KEY, JSON.stringify(next));
      } catch {}
      showToast("Got it — we'll show less like this");
      return next;
    });

    // Learn negative topic keywords from the dismissed video's title
    if (title) {
      const words = title
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4);
      if (words.length > 0) {
        setDislikedKeywords((prev) => {
          const merged = Array.from(new Set([...words.slice(0, 4), ...prev])).slice(
            0,
            60
          );
          try {
            localStorage.setItem(DISLIKED_KEYWORDS_KEY, JSON.stringify(merged));
          } catch {}
          return merged;
        });
      }
    }
  };

  const hideChannel = (channelName: string) => {
    const lower = channelName.toLowerCase();
    setHiddenChannels((prev) => {
      if (prev.includes(lower)) return prev;
      const next = [lower, ...prev].slice(0, 200);
      try {
        localStorage.setItem(HIDDEN_CHANNELS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {}
  };

  // Local recommendation algorithm:
  // 1) Top creators (excluding hidden channels)
  const algorithmTopics = useMemo(() => {
    const scores = new Map<string, number>();
    const bump = (topic: string, weight: number) => {
      const t = topic.trim();
      if (
        !t ||
        t.toLowerCase() === "youtube" ||
        t.toLowerCase() === "youtube shorts" ||
        hiddenChannels.includes(t.toLowerCase())
      ) {
        return;
      }
      scores.set(t, (scores.get(t) || 0) + weight);
    };

    savedChannels.forEach((c) => bump(c.name, 10));
    liked.slice(0, 15).forEach((v) => bump(v.channelName, 3));
    history.slice(0, 25).forEach((v, i) => {
      // Recency boost for most recently watched creators
      bump(v.channelName, i < 5 ? 3 : 1.5);
    });

    return Array.from(scores.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 6);
  }, [savedChannels, liked, history, hiddenChannels]);

  // 2) Interest keywords extracted from watched & liked video titles (for discovering NEW creators!)
  const algorithmKeywords = useMemo(() => {
    const STOP_WORDS = new Set([
      "the", "and", "for", "with", "this", "that", "from", "your", "what",
      "how", "why", "who", "when", "where", "into", "about", "after", "before",
      "over", "under", "just", "more", "most", "best", "worst", "new", "full",
      "official", "video", "short", "shorts", "part", "episode", "live", "2024",
      "2025", "2026", "you", "are", "was", "were", "have", "has", "not", "but",
      "all", "can", "will", "out", "one", "two", "made", "make", "forced",
    ]);
    const kwScores = new Map<string, number>();
    const scanTitle = (title: string, weight: number) => {
      const words = title
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
      for (const w of words) {
        kwScores.set(w, (kwScores.get(w) || 0) + weight);
      }
    };
    liked.slice(0, 15).forEach((v) => scanTitle(v.title, 2.5));
    history.slice(0, 20).forEach((v) => scanTitle(v.title, 1.5));

    return Array.from(kwScores.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([word]) => word)
      .slice(0, 5);
  }, [liked, history]);

  // 3) Already-watched video IDs so Home never repeats the same clicked videos over and over
  const watchedIds = useMemo(
    () => history.slice(0, 60).map((v) => v.id),
    [history]
  );

  return (
    <TubeContext.Provider
      value={{
        savedChannels,
        history,
        liked,
        watchLater,
        progressMap,
        saveProgress,
        getProgress,
        activeVideo,
        setActiveVideo,
        closeMiniPlayer,
        isChannelSaved,
        toggleSaveChannel,
        isLiked,
        toggleLike,
        isWatchLater,
        toggleWatchLater,
        recordWatch,
        removeFromHistory,
        clearHistory,
        hiddenVideoIds,
        hiddenChannels,
        dislikedKeywords,
        hideVideo,
        hideChannel,
        sidebarCollapsed,
        toggleSidebar,
        showToast,
        playerIframeRef,
        algorithmTopics,
        algorithmKeywords,
        watchedIds,
      }}
    >
      {children}

      {/* Liquid Glass Toast Notification */}
      {toast && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 sm:bottom-6">
          <div className="rounded-full border border-white/15 bg-[#121216]/90 px-4 py-2 text-xs font-semibold text-white shadow-2xl backdrop-blur-2xl">
            {toast}
          </div>
        </div>
      )}
    </TubeContext.Provider>
  );
}

export function useTube() {
  const ctx = useContext(TubeContext);
  if (!ctx) throw new Error("useTube must be used inside TubeProvider");
  return ctx;
}
