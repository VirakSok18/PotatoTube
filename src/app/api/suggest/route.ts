import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  if (!q) return NextResponse.json({ suggestions: [] });

  try {
    const res = await fetch(
      `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(
        q
      )}`
    );
    if (!res.ok) return NextResponse.json({ suggestions: [] });
    const data = await res.json();
    const list = Array.isArray(data?.[1]) ? data[1].slice(0, 8) : [];
    return NextResponse.json({ suggestions: list });
  } catch {
    return NextResponse.json({ suggestions: [] });
  }
}
