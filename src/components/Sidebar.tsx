"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Bookmark,
  Clock,
  Cpu,
  Flame,
  Gamepad2,
  GraduationCap,
  Heart,
  History,
  Home,
  Music,
  Newspaper,
  Podcast,
  Radio,
  Trophy,
  Tv,
} from "lucide-react";
import { useTube } from "@/components/TubeContext";

const PRIMARY_LINKS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/shorts", label: "Shorts", icon: Flame },
  { href: "/saved", label: "Saved", icon: Bookmark },
];

const YOU_LINKS = [
  { tab: "history", href: "/saved?tab=history", label: "History", icon: History },
  { tab: "watch_later", href: "/saved?tab=watch_later", label: "Watch Later", icon: Clock },
  { tab: "liked", href: "/saved?tab=liked", label: "Liked Videos", icon: Heart },
];

const EXPLORE_LINKS = [
  { cat: "Gaming", label: "Gaming", icon: Gamepad2 },
  { cat: "Music", label: "Music", icon: Music },
  { cat: "Tech", label: "Tech", icon: Cpu },
  { cat: "Live", label: "Live", icon: Radio },
  { cat: "Anime", label: "Anime", icon: Tv },
  { cat: "Sports", label: "Sports", icon: Trophy },
  { cat: "Podcasts", label: "Podcasts", icon: Podcast },
  { cat: "News", label: "News", icon: Newspaper },
  { cat: "Learning", label: "Learning", icon: GraduationCap },
];

function SidebarInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeCat = searchParams.get("category") || "";
  const activeSavedTab = searchParams.get("tab") || "";
  const { savedChannels, sidebarCollapsed } = useTube();

  if (pathname?.startsWith("/watch/")) {
    return null;
  }

  return (
    <aside
      className={`no-scrollbar fixed bottom-0 left-0 top-16 z-30 hidden flex-col overflow-y-auto border-r border-white/[0.06] bg-[#0a0a0c] py-4 transition-[width] duration-200 xl:flex ${
        sidebarCollapsed ? "w-[72px] items-center px-2" : "w-56 px-3"
      }`}
    >
      {/* Main */}
      <div className={`space-y-1 ${sidebarCollapsed ? "w-full" : ""}`}>
        {PRIMARY_LINKS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/" && !activeCat
              : item.href === "/saved"
              ? pathname === "/saved" && !activeSavedTab
              : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              className={`flex items-center rounded-xl transition ${
                sidebarCollapsed
                  ? "flex-col justify-center gap-1 py-2.5 text-[10px] font-medium"
                  : "gap-3 px-3 py-2 text-sm font-medium"
              } ${
                active
                  ? "bg-white/10 text-white"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? "text-[#38bdf8]" : ""}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>

      {!sidebarCollapsed && (
        <>
          <div className="my-3 h-px bg-white/[0.06]" />

      {/* You */}
      <div className="space-y-1">
        <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          You
        </p>
        {YOU_LINKS.map((item) => {
          const Icon = item.icon;
          const active = pathname === "/saved" && activeSavedTab === item.tab;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                active
                  ? "bg-white/10 text-white"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? "text-[#38bdf8]" : ""}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>

      {/* Saved Channels with Real Avatars */}
      {savedChannels.length > 0 && (
        <>
          <div className="my-3 h-px bg-white/[0.06]" />
          <div className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Saved Channels
            </p>
            {savedChannels.slice(0, 8).map((ch) => (
              <Link
                key={ch.name}
                href={`/channel/${encodeURIComponent(ch.name)}`}
                className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.05] hover:text-white"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#38bdf8]/15 text-[10px] font-bold text-[#38bdf8]">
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
                </span>
                <span className="truncate">{ch.name}</span>
              </Link>
            ))}
          </div>
        </>
      )}

      <div className="my-3 h-px bg-white/[0.06]" />

      {/* Explore */}
      <div className="space-y-1">
        <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Explore
        </p>
        {EXPLORE_LINKS.map((item) => {
          const Icon = item.icon;
          const active = pathname === "/" && activeCat === item.cat;
          return (
            <Link
              key={item.cat}
              href={`/?category=${encodeURIComponent(item.cat)}`}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                active
                  ? "bg-white/10 text-white"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? "text-[#38bdf8]" : ""}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
        </>
      )}
    </aside>
  );
}

export function Sidebar() {
  return (
    <Suspense fallback={null}>
      <SidebarInner />
    </Suspense>
  );
}
