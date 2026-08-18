import { NextResponse } from "next/server";
import { loadVideoData } from "@/lib/youtube";
import { generateAnalysis } from "@/lib/anthropic";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "リクエストボディが不正です" },
      { status: 400 },
    );
  }

  const { urls } = body as { urls?: unknown };
  if (!Array.isArray(urls) || urls.length === 0) {
    return NextResponse.json(
      { error: "urls (配列) を指定してください" },
      { status: 400 },
    );
  }

  const urlList = urls
    .filter((u): u is string => typeof u === "string" && u.trim().length > 0)
    .slice(0, 10);

  if (urlList.length === 0) {
    return NextResponse.json(
      { error: "有効なURLがありません" },
      { status: 400 },
    );
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY が設定されていません (.env.local を確認)" },
      { status: 500 },
    );
  }

  const videos = await Promise.all(urlList.map((u) => loadVideoData(u)));
  const usableCount = videos.filter((v) => v.transcript && !v.error).length;

  if (usableCount === 0) {
    return NextResponse.json(
      {
        error: "全ての動画で字幕を取得できませんでした",
        videos,
      },
      { status: 422 },
    );
  }

  try {
    const analysis = await generateAnalysis(videos);
    return NextResponse.json({ videos, analysis });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof Error ? e.message : "分析中に不明なエラーが発生しました",
        videos,
      },
      { status: 500 },
    );
  }
}
