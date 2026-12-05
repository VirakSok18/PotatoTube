import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { TubeProvider } from "@/components/TubeContext";
import { Navbar } from "@/components/Navbar";
import { Sidebar } from "@/components/Sidebar";
import { MiniPlayer } from "@/components/MiniPlayer";
import { MainShell } from "@/components/MainShell";
import { ScrollToTop } from "@/components/ScrollToTop";
import { TopProgressBar } from "@/components/TopProgressBar";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "PotatoTube",
  description: "PotatoTube",
};

export const viewport: Viewport = {
  themeColor: "#0a0a0c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://www.youtube-nocookie.com" />
        <link rel="preconnect" href="https://i.ytimg.com" />
        <link rel="preconnect" href="https://yt3.ggpht.com" />
      </head>
      <body
        className={`${inter.className} min-h-screen bg-[#0a0a0c] text-zinc-100 antialiased selection:bg-[#38bdf8]/30`}
        suppressHydrationWarning
      >
        <TubeProvider>
          <TopProgressBar />
          <Navbar />
          <Sidebar />
          <MainShell>{children}</MainShell>
          <MiniPlayer />
          <ScrollToTop />
        </TubeProvider>
      </body>
    </html>
  );
}
