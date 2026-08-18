# YouTube リサーチ & 台本ジェネレーター

参考にしたい YouTube 動画のURLを渡すと、字幕を取り込んで台本・タイトル・サムネ文言を生成します。

**2つの使い方があります:**

| 方式 | 費用 | 特徴 |
|---|---|---|
| **CLI + Claude Code (推奨、無料)** | 無料 | ターミナルで字幕を取得 → Claude Code (このチャット窓) に読ませて台本生成 |
| **Web アプリ + Claude API** | 有料 (API課金) | ブラウザで完結。要 `ANTHROPIC_API_KEY` |

---

## 方式1: CLI + Claude Code (無料・推奨)

### 1. URLリストを作る

```bash
cd yt-research
cp urls.txt.example urls.txt
```

`urls.txt` を開いて、参考にしたい動画のURLを1行1つ書きます。`#` で始まる行はコメントです。

### 2. 字幕を取り込む

```bash
npm run fetch
```

`research.md` が生成されます。全動画の字幕 + Claude Code への依頼テンプレが入った1つのMarkdownです。

字幕が無効化されている動画は失敗しますが、他の動画で成功していれば処理は続きます。

### 3. Claude Code に読ませる

Claude Code (このチャット窓) に一言:

```
research.md を読んで台本を作って
```

これで要約・8〜12分の完全台本・SEOタイトル案5つ・サムネ文言案5つが返ってきます。API キー不要、あなたの Claude Code プランの範囲内で動きます。

### オプション

```bash
node script/fetch.mjs my_urls.txt output.md   # 入出力ファイルを指定
```

---

## 方式2: Web アプリ + Claude API (有料)

Anthropic API キーを持っていて、ブラウザで完結させたい場合。

### 1. API キーを設定

```bash
cp .env.local.example .env.local
# .env.local を編集して ANTHROPIC_API_KEY=sk-ant-... を入れる
```

キーは https://console.anthropic.com/ で発行。Billing でクレジット登録が必要です。

### 2. 開発サーバー起動

```bash
npm run dev
```

http://localhost:3000 で URL を貼り付け → 「分析して台本を生成」。

---

## 仕組み

- **字幕取得**: `youtube-transcript` パッケージで公開字幕を取得（日本語→英語→自動の順で試行）。API キー不要。
- **メタデータ**: YouTube oEmbed でタイトル・チャンネル名取得。API キー不要。
- **台本生成**:
  - 方式1: Claude Code が `research.md` を読んで生成
  - 方式2: サーバー側で Anthropic `claude-opus-5` を呼ぶ

## ファイル構成

```
app/                     # Web アプリ (方式2)
  page.tsx
  layout.tsx
  api/analyze/route.ts
lib/                     # Web アプリ用の共通処理
  youtube.ts
  anthropic.ts
script/
  fetch.mjs              # CLI 字幕取得スクリプト (方式1)
urls.txt.example         # URL リストのテンプレ
.env.local.example       # API キー設定のテンプレ (方式2用)
```

## トラブルシューティング

- **`Transcript is disabled on this video`** → その動画には公開字幕が付いていません。字幕アイコン (CC) がある動画で試してください。
- **方式2 で 401 authentication_error** → `.env.local` の API キーが無効。前後の空白・引用符に注意し、`npm run dev` を再起動してください。
- **YouTube 側の仕様変更で字幕取得に失敗し始めた** → `npm i youtube-transcript@latest` で更新してください。
