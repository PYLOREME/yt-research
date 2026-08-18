import Anthropic from "@anthropic-ai/sdk";
import type { VideoData } from "./youtube";

export type AnalysisResult = {
  script: string;
  titles: string[];
  thumbnails: string[];
  summary: string;
};

const SYSTEM_PROMPT = `あなたはYouTube動画のリサーチと台本執筆に特化したエキスパートです。
複数の参考動画の文字起こしをもとに、視聴維持率が高く、教育的価値のあるYouTube動画の台本を作成します。

台本執筆の原則:
- 冒頭15秒で「見る理由」を明示するフック（結論の予告・意外性・数字・問い）
- 各セクションの終わりに次セクションへのブリッジ（オープンループ）を入れ離脱を防ぐ
- 抽象論ではなく具体例・エピソード・数字で説得
- 教育的コンテンツとして知識が確実に定着する構造（前提→本論→反証→結論→行動）
- 冗長な挨拶や自己紹介は最小化、内容の密度を最大化
- 尺の目安は8〜12分（本文で目安の話数を明記）

タイトルの原則:
- 検索意図（キーワード）と感情フック（好奇心・利得・回避）を両立
- 32文字以内推奨、検索されやすい主要ワードは前半に配置
- 誇張しすぎず、動画内容と一致させる

サムネイル文言の原則:
- 3〜10文字程度、視覚的インパクト
- 短くても意味が伝わる（数字・逆説・断定）
- タイトルと重複しない補完的な訴求`;

function buildUserPrompt(videos: VideoData[]): string {
  const okVideos = videos.filter((v) => v.transcript && !v.error);
  const sources = okVideos
    .map((v, i) => {
      const header = `【参考動画 ${i + 1}】\nタイトル: ${v.title ?? "不明"}\nチャンネル: ${v.author ?? "不明"}\nURL: ${v.url}`;
      const body = `文字起こし:\n${v.transcript.slice(0, 30000)}`;
      return `${header}\n\n${body}`;
    })
    .join("\n\n---\n\n");

  return `以下は参考動画の文字起こしです。これらの内容を分析・統合し、次の3つを出力してください。

${sources}

---

# 出力形式

必ず以下のJSON形式のみで返してください。他のテキストは一切含めないでください。

{
  "summary": "参考動画から抽出した主要な論点・共通テーマ・独自の観点を200〜400字でまとめる",
  "script": "YouTube動画の完全な台本（Markdown）。以下のセクションを含めること:\\n\\n## フック（0:00〜0:15）\\n## 導入（0:15〜1:00）\\n## 本論1〜3\\n## まとめ・行動喚起\\n\\n各セクションで話す内容を実際のトーク調で全文書く。ト書き（『ここで図を出す』など）や、想定尺（例: 約2分）も併記。視聴維持を高めるためのオープンループ、具体例、数字、反証を意識的に埋め込む。",
  "titles": ["候補1", "候補2", "候補3", "候補4", "候補5"],
  "thumbnails": ["文言1", "文言2", "文言3", "文言4", "文言5"]
}

titlesは検索SEOを意識した5案。thumbnailsはクリック率最大化を狙う5案（各3〜10文字程度）。`;
}

export async function generateAnalysis(
  videos: VideoData[],
): Promise<AnalysisResult> {
  const client = new Anthropic();
  const usable = videos.filter((v) => v.transcript && !v.error);
  if (usable.length === 0) {
    throw new Error("有効な文字起こしが取得できた動画がありません");
  }

  const response = await client.messages.create({
    model: "claude-opus-5",
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high" },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: buildUserPrompt(videos),
      },
    ],
  });

  if (response.stop_reason === "refusal") {
    throw new Error("モデルが応答を拒否しました");
  }

  const textBlock = response.content.find(
    (b): b is Anthropic.TextBlock => b.type === "text",
  );
  if (!textBlock) {
    throw new Error("モデルからテキスト応答が得られませんでした");
  }

  const raw = textBlock.text.trim();
  const jsonText = extractJson(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error("モデル出力のJSONをパースできませんでした");
  }

  const obj = parsed as Partial<AnalysisResult>;
  if (
    typeof obj.script !== "string" ||
    typeof obj.summary !== "string" ||
    !Array.isArray(obj.titles) ||
    !Array.isArray(obj.thumbnails)
  ) {
    throw new Error("モデル出力の形式が不正です");
  }
  return {
    script: obj.script,
    summary: obj.summary,
    titles: obj.titles.slice(0, 5).map(String),
    thumbnails: obj.thumbnails.slice(0, 5).map(String),
  };
}

function extractJson(text: string): string {
  const fence = text.match(/```json\s*([\s\S]*?)```/i);
  if (fence) return fence[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) return text.slice(start, end + 1);
  return text;
}
