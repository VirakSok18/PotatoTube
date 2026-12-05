"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GripHorizontal, Maximize2, X } from "lucide-react";
import { useTube } from "@/components/TubeContext";

export function MiniPlayer() {
  const pathname = usePathname();
  const {
    activeVideo,
    closeMiniPlayer,
    getProgress,
    saveProgress,
    playerIframeRef,
  } = useTube();

  const lastSavedRef = useRef(0);
  const durationRef = useRef(0);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [miniPos, setMiniPos] = useState<{ x: number; y: number } | null>(null);
  const [miniWidth, setMiniWidth] = useState(360);
  const [isInteracting, setIsInteracting] = useState(false);
  const [slotRect, setSlotRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    try {
      const savedW = Number(localStorage.getItem("potatotube_mini_width_v1"));
      if (Number.isFinite(savedW) && savedW >= 300 && savedW <= 760) {
        setMiniWidth(savedW);
      }
    } catch {}
  }, []);

  const startResize = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const container = e.currentTarget.parentElement;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const chromeHeight = rect.height - (rect.width * 9) / 16;
    const origRight = rect.right;
    const origBottom = rect.bottom;
    const startX = e.clientX;
    const startW = rect.width;

    setIsInteracting(true);

    const onMove = (ev: PointerEvent) => {
      const maxAllowedW = Math.min(800, origRight - 12);
      const nextW = Math.max(
        300,
        Math.min(maxAllowedW, Math.round(startW + (startX - ev.clientX)))
      );
      const nextH = (nextW * 9) / 16 + chromeHeight;
      setMiniWidth(nextW);
      if (miniPos) {
        setMiniPos({
          x: Math.max(12, origRight - nextW),
          y: Math.max(12, origBottom - nextH),
        });
      }
      try {
        localStorage.setItem("potatotube_mini_width_v1", String(nextW));
      } catch {}
    };
    const onUp = () => {
      setIsInteracting(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const isWatchPage =
    Boolean(activeVideo) && pathname === `/watch/${activeVideo?.id}`;
  const isShortsPage = Boolean(pathname?.startsWith("/shorts"));

  // Track #potatotube-stage-slot position on /watch/[id] so the ONE iframe docks seamlessly with ZERO reload
  useEffect(() => {
    if (!isWatchPage) {
      setSlotRect(null);
      return;
    }

    const syncRect = () => {
      const slot = document.getElementById("potatotube-stage-slot");
      if (!slot) return;
      const r = slot.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setSlotRect({
          top: r.top,
          left: r.left,
          width: r.width,
          height: r.height,
        });
      }
    };

    syncRect();
    const raf = requestAnimationFrame(syncRect);
    const t1 = setTimeout(syncRect, 120);
    const t2 = setTimeout(syncRect, 260);

    const slot = document.getElementById("potatotube-stage-slot");
    let ro: ResizeObserver | null = null;
    if (slot && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(syncRect);
      ro.observe(slot);
      if (slot.parentElement) ro.observe(slot.parentElement);
    }

    window.addEventListener("resize", syncRect);
    window.addEventListener("scroll", syncRect, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
      ro?.disconnect();
      window.removeEventListener("resize", syncRect);
      window.removeEventListener("scroll", syncRect);
    };
  }, [isWatchPage, pathname]);

  // Freeze initial startSec per videoId so saving progress NEVER reloads the iframe
  const initialStartSec = useMemo(() => {
    if (!activeVideo) return 0;
    const saved = getProgress(activeVideo.id);
    if (!saved || saved.timeSec < 5) return 0;
    if (saved.durationSec > 0 && saved.timeSec >= saved.durationSec - 10) {
      return 0;
    }
    return saved.timeSec;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVideo?.id]);

  // Save watch progress every 3s whether docked on Watch page OR floating in Mini-Player
  useEffect(() => {
    if (!activeVideo || isShortsPage) return;
    const onMessage = (e: MessageEvent) => {
      if (typeof e.data !== "string") return;
      try {
        const msg = JSON.parse(e.data);
        if (msg?.event === "infoDelivery" && msg.info) {
          if (typeof msg.info.duration === "number" && msg.info.duration > 0) {
            durationRef.current = msg.info.duration;
          }
          if (typeof msg.info.volume === "number") {
            try {
              localStorage.setItem(
                "potatotube_volume_v1",
                String(Math.round(msg.info.volume))
              );
            } catch {}
          }
          if (typeof msg.info.muted === "boolean") {
            try {
              localStorage.setItem(
                "potatotube_muted_v1",
                msg.info.muted ? "1" : "0"
              );
            } catch {}
          }
          if (typeof msg.info.currentTime === "number") {
            const t = msg.info.currentTime;
            if (Math.abs(t - lastSavedRef.current) >= 3) {
              lastSavedRef.current = t;
              saveProgress(activeVideo.id, t, durationRef.current);
            }
          }
        }
      } catch {}
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [activeVideo, isShortsPage, saveProgress]);

  const startDrag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("a, button")) return;
    e.preventDefault();
    const el = e.currentTarget.parentElement;
    if (!el) return;
    setIsInteracting(true);
    const rect = el.getBoundingClientRect();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      ev.preventDefault();
      const nextX = Math.max(
        8,
        Math.min(
          window.innerWidth - rect.width - 8,
          dragRef.current.origX + (ev.clientX - dragRef.current.startX)
        )
      );
      const nextY = Math.max(
        8,
        Math.min(
          window.innerHeight - rect.height - 8,
          dragRef.current.origY + (ev.clientY - dragRef.current.startY)
        )
      );
      setMiniPos({ x: nextX, y: nextY });
    };
    const onUp = () => {
      setIsInteracting(false);
      dragRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  if (!activeVideo || isShortsPage) {
    return null;
  }

  const dockedStyle: React.CSSProperties | undefined =
    isWatchPage && slotRect
      ? {
          position: "fixed",
          top: slotRect.top,
          left: slotRect.left,
          width: slotRect.width,
          height: slotRect.height,
          zIndex: 25,
        }
      : miniPos
      ? {
          position: "fixed",
          top: miniPos.y,
          left: miniPos.x,
          width: miniWidth,
          zIndex: 50,
        }
      : {
          width: miniWidth,
        };

  return (
    <div
      style={dockedStyle}
      className={
        isWatchPage && slotRect
          ? "overflow-hidden bg-black shadow-2xl"
          : `${
              miniPos ? "" : "fixed bottom-20 right-3 sm:bottom-5 sm:right-5"
            } z-50 max-w-[210px] overflow-hidden rounded-2xl border border-white/15 bg-[#121216]/95 shadow-[0_20px_60px_rgba(0,0,0,0.75)] backdrop-blur-2xl sm:max-w-[calc(100vw-2rem)]`
      }
    >
      {/* Left edge & Top-Left corner resize handles (desktop only so mobile drags never get hijacked) */}
      {!isWatchPage && (
        <>
          <div
            onPointerDown={startResize}
            title="Drag left edge to resize"
            className="absolute inset-y-0 left-0 z-30 hidden w-2.5 cursor-ew-resize hover:bg-[#38bdf8]/30 sm:block"
          />
          <div
            onPointerDown={startResize}
            title="Drag top-left corner to resize"
            className="absolute left-0 top-0 z-40 hidden h-5 w-5 cursor-nwse-resize rounded-br-lg hover:bg-[#38bdf8]/40 sm:block"
          />
        </>
      )}

      {/* Visible top drag handle (touch-none so mobile dragging never scrolls the page) */}
      {!isWatchPage && (
        <div
          onPointerDown={startDrag}
          title="Drag bar to move mini-player"
          className="flex touch-none cursor-grab items-center justify-center gap-1.5 border-b border-white/[0.08] bg-[#16161c] px-3 py-2 text-[11px] font-medium text-zinc-400 select-none active:cursor-grabbing sm:py-1.5"
        >
          <GripHorizontal className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
        </div>
      )}
      <div
        className={
          isWatchPage && slotRect
            ? "h-full w-full bg-black"
            : "relative aspect-video w-full bg-black"
        }
      >
        <iframe
          ref={playerIframeRef}
          key={activeVideo.id}
          onLoad={() => {
            const win = playerIframeRef.current?.contentWindow;
            if (!win) return;
            win.postMessage(JSON.stringify({ event: "listening", id: 1 }), "*");
            try {
              const savedVol = Number(
                localStorage.getItem("potatotube_volume_v1")
              );
              if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 100) {
                win.postMessage(
                  JSON.stringify({
                    event: "command",
                    func: "setVolume",
                    args: [savedVol],
                  }),
                  "*"
                );
              }
              if (localStorage.getItem("potatotube_muted_v1") === "1") {
                win.postMessage(
                  JSON.stringify({ event: "command", func: "mute", args: [] }),
                  "*"
                );
              }
            } catch {}
            win.postMessage(
              JSON.stringify({ event: "command", func: "playVideo", args: [] }),
              "*"
            );
          }}
          src={`https://www.youtube-nocookie.com/embed/${activeVideo.id}?autoplay=1&rel=0&modestbranding=1&enablejsapi=1${
            initialStartSec > 0 ? `&start=${initialStartSec}` : ""
          }`}
          title={activeVideo.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className={`h-full w-full ${isInteracting ? "pointer-events-none" : ""}`}
        />
      </div>

      {/* Draggable Mini-player footer bar (hidden when docked on Watch page) */}
      {!isWatchPage && (
        <div
          onPointerDown={startDrag}
          title="Drag to move mini-player"
          className="flex touch-none cursor-grab items-center justify-between gap-2 px-3 py-2.5 active:cursor-grabbing select-none"
        >
          <Link
            href={`/watch/${activeVideo.id}`}
            className="group min-w-0 flex-1"
          >
            <p className="truncate text-xs font-bold text-white transition group-hover:text-[#38bdf8]">
              {activeVideo.title}
            </p>
            <p className="truncate text-[11px] text-zinc-400">
              {activeVideo.channelName}
            </p>
          </Link>

          <div className="flex shrink-0 items-center gap-1">
            <Link
              href={`/watch/${activeVideo.id}`}
              title="Expand back to video"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-zinc-200 transition hover:bg-white/15 hover:text-white"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={closeMiniPlayer}
              title="Close mini player"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-zinc-200 transition hover:bg-rose-500/25 hover:text-rose-400"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
