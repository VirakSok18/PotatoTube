"use client";

import React, { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

export function ScrollToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 520);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      title="Back to top"
      aria-label="Scroll to top"
      className="fixed bottom-20 left-5 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#121216]/85 text-zinc-200 shadow-2xl backdrop-blur-2xl transition hover:border-[#38bdf8]/50 hover:text-[#38bdf8] sm:bottom-6 xl:left-64"
    >
      <ArrowUp className="h-4 w-4" />
    </button>
  );
}
