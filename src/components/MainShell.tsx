"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { useTube } from "@/components/TubeContext";

export function MainShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { sidebarCollapsed } = useTube();
  const isWatch = pathname?.startsWith("/watch/");
  const isShorts = pathname?.startsWith("/shorts");

  return (
    <main
      className={`w-full transition-[padding] duration-200 sm:px-6 sm:pb-12 sm:pt-20 xl:pr-6 ${
        isShorts ? "px-0 pb-0 pt-0" : "px-4 pb-24 pt-20"
      } ${
        isWatch ? "xl:pl-6" : sidebarCollapsed ? "xl:pl-24" : "xl:pl-60"
      }`}
    >
      <div key={pathname} className="page-enter">
        {children}
      </div>
    </main>
  );
}
