"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { useTube } from "@/components/TubeContext";

export function MainShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { sidebarCollapsed } = useTube();
  const isWatch = pathname?.startsWith("/watch/");

  return (
    <main
      className={`w-full px-4 pb-24 pt-20 transition-[padding] duration-200 sm:px-6 sm:pb-12 xl:pr-6 ${
        isWatch ? "xl:pl-6" : sidebarCollapsed ? "xl:pl-24" : "xl:pl-60"
      }`}
    >
      <div key={pathname} className="page-enter">
        {children}
      </div>
    </main>
  );
}
