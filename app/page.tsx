"use client";

import { useState } from "react";

type VideoData = {
  url: string;
  videoId: string;
  title: string | null;
  author: string | null;
  transcript: string;
  transcriptLanguage: string | null;
  wordCount: number;
  error?: string;
};

type Analysis = {
  summary: string;
  script: string;
  titles: string[];
  thumbnails: string[];
};

type ApiResponse = {
  videos?: VideoData[];
  analysis?: Analysis;
  error?: string;
};

export default function Home() {
  const [urlsText, setUrlsText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ApiResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setResult(null);
    const urls = urlsText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (urls.length === 0) {
      setErrorMsg("YouTube URLを1つ以上入力してください");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ urls }),
      });
      const data: ApiResponse = await res.json();
      setResult(data);
      if (!res.ok && data.error) setErrorMsg(data.error);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "通信エラー");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-4xl px-6 py-10">
        <header className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">
            YouTube リサーチ & 台本ジェネレーター
          </h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            参考動画のURLを貼り付けると、字幕を取り込み、教育的で視聴維持率の高い台本、SEOタイトル、CTR最大化サムネ文言を出力します。
          </p>
        </header>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="text-sm font-medium">
              YouTube URL（1行1つ、最大10件）
            </span>
            <textarea
              value={urlsText}
              onChange={(e) => setUrlsText(e.target.value)}
              rows={6}
              placeholder={
                "https://www.youtube.com/watch?v=...\nhttps://youtu.be/..."
              }
              className="mt-2 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-3 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "分析中… (最大数分)" : "分析して台本を生成"}
          </button>
        </form>

        {errorMsg && (
          <div className="mt-6 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 dark:border-red-800 p-4 text-sm text-red-800 dark:text-red-200">
            {errorMsg}
          </div>
        )}

        {result?.videos && result.videos.length > 0 && (
          <section className="mt-10">
            <h2 className="text-xl font-semibold mb-3">取り込み結果</h2>
            <div className="space-y-3">
              {result.videos.map((v, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-medium truncate">
                        {v.title ?? "(タイトル不明)"}
                      </div>
                      <div className="text-xs text-zinc-500 truncate">
                        {v.author ?? "?"} · {v.url}
                      </div>
                    </div>
                    <div className="text-xs whitespace-nowrap">
                      {v.error ? (
                        <span className="text-red-600">✗ {v.error}</span>
                      ) : (
                        <span className="text-emerald-600">
                          ✓ {v.wordCount} 語
                          {v.transcriptLanguage
                            ? ` (${v.transcriptLanguage})`
                            : ""}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {result?.analysis && (
          <section className="mt-10 space-y-8">
            <div>
              <h2 className="text-xl font-semibold mb-2">要約</h2>
              <p className="whitespace-pre-wrap rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 text-sm leading-relaxed">
                {result.analysis.summary}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xl font-semibold">台本</h2>
                <CopyButton text={result.analysis.script} />
              </div>
              <pre className="whitespace-pre-wrap rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 text-sm leading-relaxed font-sans">
                {result.analysis.script}
              </pre>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <h2 className="text-xl font-semibold mb-2">
                  タイトル案 (SEO重視)
                </h2>
                <ol className="list-decimal pl-6 space-y-2">
                  {result.analysis.titles.map((t, i) => (
                    <li
                      key={i}
                      className="rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-2 text-sm"
                    >
                      {t}
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h2 className="text-xl font-semibold mb-2">
                  サムネ文言案 (CTR重視)
                </h2>
                <ol className="list-decimal pl-6 space-y-2">
                  {result.analysis.thumbnails.map((t, i) => (
                    <li
                      key={i}
                      className="rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-2 text-sm font-semibold"
                    >
                      {t}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="text-xs rounded border border-zinc-300 dark:border-zinc-700 px-2 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
    >
      {copied ? "コピー済み" : "台本をコピー"}
    </button>
  );
}
