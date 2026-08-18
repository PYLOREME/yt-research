#!/usr/bin/env node
// YouTube URLリストから字幕を取得し、Claude Codeに読ませるためのMarkdownを生成する。
// 使い方: node script/fetch.mjs [urls.txt] [research.md]

import { YoutubeTranscript } from "youtube-transcript";
import fs from "node:fs/promises";
import path from "node:path";

const YT_ID_RE =
  /(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;

function extractId(url) {
  const t = url.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(t)) return t;
  const m = t.match(YT_ID_RE);
  return m ? m[1] : null;
}

async function oembed(videoId) {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
    );
    if (!res.ok) return { title: null, author: null };
    const data = await res.json();
    return {
      title: data.title ?? null,
      author: data.author_name ?? null,
    };
  } catch {
    return { title: null, author: null };
  }
}

async function transcript(videoId) {
  let lastErr = null;
  for (const lang of ["ja", "en", undefined]) {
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
  throw lastErr ?? new Error("字幕なし");
}

function pad(i, total) {
  const w = String(total).length;
  return String(i + 1).padStart(w, " ");
}

async function main() {
  const inputPath = process.argv[2] ?? "urls.txt";
  const outputPath = process.argv[3] ?? "research.md";

  let raw;
  try {
    raw = await fs.readFile(inputPath, "utf8");
  } catch {
    console.error(
      `[error] ${inputPath} が見つかりません。urls.txt.example をコピーして作成してください:`,
    );
    console.error(`  cp urls.txt.example urls.txt`);
    process.exit(1);
  }

  const urls = raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("#"));

  if (urls.length === 0) {
    console.error(`[error] ${inputPath} に有効なURLがありません`);
    process.exit(1);
  }

  console.log(`[fetch] ${inputPath} から ${urls.length} 件のURLを読み込みました\n`);

  const results = [];
  for (const [i, url] of urls.entries()) {
    const idx = pad(i, urls.length);
    const id = extractId(url);
    if (!id) {
      console.log(`  [${idx}/${urls.length}] ✗ 無効なURL: ${url}`);
      results.push({ url, error: "無効なURL" });
      continue;
    }
    process.stdout.write(`  [${idx}/${urls.length}] ${id} … `);
    try {
      const [meta, tr] = await Promise.all([oembed(id), transcript(id)]);
      const wc = tr.text.split(/\s+/).length;
      console.log(
        `✓ ${meta.title ?? "(タイトル不明)"} (${wc}語, ${tr.lang ?? "?"})`,
      );
      results.push({
        url,
        id,
        title: meta.title,
        author: meta.author,
        transcript: tr.text,
        lang: tr.lang,
      });
    } catch (e) {
      const meta = await oembed(id);
      const msg = e instanceof Error ? e.message : String(e);
      console.log(`✗ ${msg}`);
      results.push({
        url,
        id,
        title: meta.title,
        author: meta.author,
        error: msg,
      });
    }
  }

  const ok = results.filter((r) => r.transcript);
  const failed = results.filter((r) => !r.transcript);

  const now = new Date().toISOString();
  const lines = [];
  lines.push(`# YouTube リサーチ素材`);
  lines.push(``);
  lines.push(`- 生成日時: ${now}`);
  lines.push(`- 入力: ${inputPath}`);
  lines.push(`- 取得成功: ${ok.length} / ${results.length}`);
  lines.push(``);

  if (failed.length) {
    lines.push(`## 取得失敗`);
    lines.push(``);
    for (const f of failed) {
      lines.push(
        `- ${f.title ?? "(タイトル不明)"} — ${f.url}  \n  理由: ${f.error}`,
      );
    }
    lines.push(``);
  }

  lines.push(`## 参考動画の文字起こし`);
  lines.push(``);
  for (const [i, r] of ok.entries()) {
    lines.push(`### 参考動画 ${i + 1}: ${r.title ?? "(タイトル不明)"}`);
    lines.push(``);
    lines.push(`- チャンネル: ${r.author ?? "不明"}`);
    lines.push(`- URL: ${r.url}`);
    lines.push(`- 字幕言語: ${r.lang ?? "?"}`);
    lines.push(``);
    lines.push(`#### 文字起こし`);
    lines.push(``);
    lines.push(r.transcript);
    lines.push(``);
    lines.push(`---`);
    lines.push(``);
  }

  lines.push(`## Claude Code への依頼テンプレ`);
  lines.push(``);
  lines.push(`このファイルを Claude Code に読ませて、次のように依頼してください:`);
  lines.push(``);
  lines.push("```");
  lines.push(`research.md を読んで、参考動画の内容を統合したうえで以下を作ってください:`);
  lines.push(``);
  lines.push(`1. **要約** (200〜400字)`);
  lines.push(`   参考動画から抽出した主要な論点・共通テーマ・独自の観点をまとめる`);
  lines.push(``);
  lines.push(`2. **YouTube 台本 (8〜12分想定・Markdown)**`);
  lines.push(`   - フック (0:00〜0:15): 「見る理由」を明示する結論の予告・数字・問い`);
  lines.push(`   - 導入 (0:15〜1:00)`);
  lines.push(`   - 本論 1〜3`);
  lines.push(`   - まとめ・行動喚起`);
  lines.push(`   - 各セクションで実際のトーク調で全文を書く`);
  lines.push(`   - ト書き (『ここで図を出す』など) と想定尺を併記`);
  lines.push(`   - 視聴維持を高めるためオープンループ・具体例・数字・反証を意識的に埋め込む`);
  lines.push(``);
  lines.push(`3. **SEO タイトル案 5つ**`);
  lines.push(`   - 32 文字以内、検索キーワードは前半に配置`);
  lines.push(`   - 感情フック (好奇心・利得・回避) を絡める`);
  lines.push(``);
  lines.push(`4. **CTR 最大化サムネ文言案 5つ**`);
  lines.push(`   - 3〜10 文字程度、視覚的インパクト重視`);
  lines.push(`   - タイトルと重複しない補完的訴求`);
  lines.push("```");
  lines.push(``);

  const md = lines.join("\n");
  await fs.writeFile(outputPath, md, "utf8");

  const abs = path.resolve(outputPath);
  console.log(``);
  console.log(`[write] ${abs}`);
  console.log(`        ${md.length.toLocaleString()} 文字 / ${ok.length} 動画分の字幕`);
  console.log(``);
  console.log(`次のステップ:`);
  console.log(`  Claude Code のチャットに以下を貼り付けてください。`);
  console.log(``);
  console.log(`    ${outputPath} を読んで、末尾の「依頼テンプレ」に従って台本を作ってください。`);
  console.log(``);
}

main().catch((e) => {
  console.error(`[fatal]`, e);
  process.exit(1);
});
