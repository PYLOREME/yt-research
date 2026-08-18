import { YoutubeTranscript } from "youtube-transcript";

export type VideoData = {
  url: string;
  videoId: string;
  title: string | null;
  author: string | null;
  transcript: string;
  transcriptLanguage: string | null;
  wordCount: number;
  error?: string;
};

const YT_ID_RE =
  /(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;

export function extractVideoId(url: string): string | null {
  const trimmed = url.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(YT_ID_RE);
  return match ? match[1] : null;
}

async function fetchOEmbed(
  videoId: string,
): Promise<{ title: string | null; author: string | null }> {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
      { cache: "no-store" },
    );
    if (!res.ok) return { title: null, author: null };
    const data = (await res.json()) as { title?: string; author_name?: string };
    return {
      title: data.title ?? null,
      author: data.author_name ?? null,
    };
  } catch {
    return { title: null, author: null };
  }
}

async function fetchTranscript(
  videoId: string,
): Promise<{ text: string; lang: string | null }> {
  const langPreferences = ["ja", "en", undefined];
  let lastErr: unknown = null;
  for (const lang of langPreferences) {
    try {
      const items = await YoutubeTranscript.fetchTranscript(
        videoId,
        lang ? { lang } : undefined,
      );
      const text = items
        .map((i) => i.text.replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join(" ");
      if (text) return { text, lang: lang ?? null };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error("No transcript available");
}

export async function loadVideoData(url: string): Promise<VideoData> {
  const videoId = extractVideoId(url);
  if (!videoId) {
    return {
      url,
      videoId: "",
      title: null,
      author: null,
      transcript: "",
      transcriptLanguage: null,
      wordCount: 0,
      error: "有効なYouTube URLではありません",
    };
  }

  try {
    const [meta, transcript] = await Promise.all([
      fetchOEmbed(videoId),
      fetchTranscript(videoId),
    ]);
    return {
      url,
      videoId,
      title: meta.title,
      author: meta.author,
      transcript: transcript.text,
      transcriptLanguage: transcript.lang,
      wordCount: transcript.text.split(/\s+/).length,
    };
  } catch (e) {
    const meta = await fetchOEmbed(videoId);
    return {
      url,
      videoId,
      title: meta.title,
      author: meta.author,
      transcript: "",
      transcriptLanguage: null,
      wordCount: 0,
      error:
        e instanceof Error
          ? `字幕を取得できませんでした: ${e.message}`
          : "字幕を取得できませんでした",
    };
  }
}
