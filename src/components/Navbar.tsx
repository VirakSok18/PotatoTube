"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { TabBar } from "glisse";
import { Bookmark, Clock, Flame, Home, Menu, Search, X } from "lucide-react";
import { useTube } from "@/components/TubeContext";

const NAV_ITEMS = [
  { id: "/", label: "Home", href: "/", icon: Home },
  { id: "/shorts", label: "Shorts", href: "/shorts", icon: Flame },
  { id: "/saved", label: "Saved", href: "/saved", icon: Bookmark },
];

function getTabId(pathname: string | null): string {
  if (!pathname || pathname === "/") return "/";
  if (pathname.startsWith("/shorts")) return "/shorts";
  if (pathname.startsWith("/saved")) return "/saved";
  return "/";
}

function NavbarInner() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toggleSidebar } = useTube();
  const urlQ = searchParams.get("q") || "";

  const [query, setQuery] = useState(urlQ);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [activeSuggestIdx, setActiveSuggestIdx] = useState(-1);
  const [activeTab, setActiveTab] = useState(() => getTabId(pathname));
  const [scrolled, setScrolled] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Press "/" anywhere (outside inputs) to focus search, Escape to blur
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      if (e.key === "/" && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setShowSuggest(true);
      } else if (e.key === "Escape" && target === searchInputRef.current) {
        setShowSuggest(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("potatotube_recent_searches_v1");
      if (saved) setRecentSearches(JSON.parse(saved));
    } catch {}
  }, []);

  const saveRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const next = [
        term,
        ...prev.filter((t) => t.toLowerCase() !== term.toLowerCase()),
      ].slice(0, 6);
      try {
        localStorage.setItem(
          "potatotube_recent_searches_v1",
          JSON.stringify(next)
        );
      } catch {}
      return next;
    });
  };

  const removeRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((t) => t !== term);
      try {
        localStorage.setItem(
          "potatotube_recent_searches_v1",
          JSON.stringify(next)
        );
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    setQuery(urlQ);
  }, [urlQ]);

  useEffect(() => {
    setActiveTab(getTabId(pathname));
  }, [pathname]);

  useEffect(() => {
    NAV_ITEMS.forEach((item) => router.prefetch(item.href));
  }, [router]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close suggestions when clicking outside
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setShowSuggest(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  // Live YouTube autocomplete suggestions
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || !showSuggest) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/suggest?q=${encodeURIComponent(trimmed)}`
        );
        const data = await res.json();
        setSuggestions(data.suggestions || []);
        setActiveSuggestIdx(-1);
      } catch {
        setSuggestions([]);
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [query, showSuggest]);

  function handleTabChange(nextId: string) {
    setActiveTab(nextId);
    router.push(nextId);
  }

  function runSearch(term: string) {
    const trimmed = term.trim();
    setShowSuggest(false);
    setQuery(trimmed);
    if (trimmed) {
      saveRecentSearch(trimmed);
      setActiveTab("/");
      router.push(`/?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/");
    }
  }

  const isShorts = pathname?.startsWith("/shorts");

  return (
    <>
      <header
        className={`pointer-events-none fixed inset-x-0 top-0 z-40 justify-center px-4 pt-3 sm:px-6 ${
          isShorts ? "hidden sm:flex" : "flex"
        }`}
      >
        <div
          className={`pointer-events-auto flex w-full items-center justify-between gap-3 transition-[max-width,padding,background-color,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            scrolled
              ? "max-w-4xl rounded-full border border-white/15 bg-[#0e0e11]/88 px-4 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_12px_36px_rgba(0,0,0,0.55)] backdrop-blur-2xl"
              : "max-w-[1800px] rounded-full border border-transparent bg-transparent px-1 py-2 shadow-none"
          }`}
        >
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Toggle sidebar"
              title="Toggle sidebar"
              className="-ml-3.5 hidden h-9 w-9 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white xl:flex"
            >
              <Menu className="h-4 w-4" />
            </button>
            <Link href="/" className="flex shrink-0 items-center gap-2.5">
              <img
                src="/potato-mascot.svg"
                alt="PotatoTube"
                className="h-8 w-8 rounded-full"
              />
              <span className="hidden text-base font-bold tracking-tight text-white md:inline">
                Potato<span className="text-[#38bdf8]">Tube</span>
              </span>
            </Link>
          </div>

          <div className="hidden sm:block">
            <TabBar
              items={NAV_ITEMS.map((item) => ({
                value: item.id,
                label: item.label,
              }))}
              value={activeTab}
              onValueChange={handleTabChange}
              aria-label="Primary navigation"
            />
          </div>

          <div
            ref={searchBoxRef}
            className="relative flex-1 max-w-sm lg:flex-none lg:w-80"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runSearch(query);
              }}
            >
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9aa6bc]" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onFocus={() => setShowSuggest(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowSuggest(true);
                  setActiveSuggestIdx(-1);
                }}
                onKeyDown={(e) => {
                  if (!showSuggest || suggestions.length === 0) return;
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActiveSuggestIdx((i) =>
                      i < suggestions.length - 1 ? i + 1 : 0
                    );
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActiveSuggestIdx((i) =>
                      i > 0 ? i - 1 : suggestions.length - 1
                    );
                  } else if (e.key === "Escape") {
                    setShowSuggest(false);
                    setActiveSuggestIdx(-1);
                  } else if (e.key === "Enter" && activeSuggestIdx >= 0) {
                    e.preventDefault();
                    runSearch(suggestions[activeSuggestIdx]);
                  }
                }}
                placeholder="Search videos, channels..."
                className="h-9 w-full rounded-full border border-white/12 bg-white/[0.06] pl-10 pr-8 text-sm text-white placeholder-[#9aa6bc] transition-colors focus:border-[#38bdf8]/60 focus:bg-white/[0.1] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => runSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9aa6bc] hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </form>

            {/* Recent Searches (when empty) or Live Auto-Suggest Dropdown */}
            {showSuggest &&
              !query.trim() &&
              recentSearches.length > 0 && (
                <div className="absolute left-0 right-0 top-11 z-50 overflow-hidden rounded-2xl border border-white/12 bg-[#141418]/98 py-1.5 shadow-2xl backdrop-blur-2xl">
                  {recentSearches.map((term) => (
                    <div
                      key={term}
                      className="flex items-center justify-between px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
                    >
                      <button
                        type="button"
                        onClick={() => runSearch(term)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <Clock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                        <span className="truncate">{term}</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeRecentSearch(term);
                        }}
                        aria-label={`Remove ${term}`}
                        className="ml-2 text-zinc-500 hover:text-rose-400"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

            {showSuggest && query.trim() && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-11 z-50 overflow-hidden rounded-2xl border border-white/12 bg-[#141418]/98 py-1.5 shadow-2xl backdrop-blur-2xl">
                {suggestions.map((s, idx) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => runSearch(s)}
                    className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium transition ${
                      idx === activeSuggestIdx
                        ? "bg-white/15 text-white"
                        : "text-zinc-200 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    <span className="truncate">{s}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-3 left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-sm -translate-x-1/2 rounded-full border border-white/12 bg-[#121216]/90 p-1.5 shadow-2xl backdrop-blur-2xl sm:hidden">
        <div className="grid grid-cols-3 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeTab;
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-full py-2 text-[11px] font-medium transition ${
                  isActive
                    ? "bg-[#38bdf8]/18 text-[#38bdf8]"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

export function Navbar() {
  return (
    <Suspense fallback={<div className="h-16" />}>
      <NavbarInner />
    </Suspense>
  );
}
