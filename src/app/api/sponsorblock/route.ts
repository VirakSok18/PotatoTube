import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim() || "";
  if (!id) return NextResponse.json({ segments: [] });

  try {
    const categories = encodeURIComponent(
      JSON.stringify(["sponsor", "selfpromo", "interaction"])
    );
    const res = await fetch(
      `https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(
        id
      )}&categories=${categories}`,
      { next: { revalidate: 3600 } }
    );
    if (!res.ok) return NextResponse.json({ segments: [] });
    const data = await res.json();
    return NextResponse.json({
      segments: Array.isArray(data) ? data : [],
    });
  } catch {
    return NextResponse.json({ segments: [] });
  }
}
