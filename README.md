# TOKN ChatGPT WASM Counter

ChatGPT / OpenAI Chat Completions向けのトークンカウンター。

## 処理概要

- 本文トークン: Rust crate `tiktoken` の OpenAI互換BPEでカウントします。
- Chatメッセージ構造: OpenAI Cookbook の `num_tokens_from_messages` と同じ考え方で、`system` / `user` メッセージの構造トークンを加算します。
- `gpt-4o`, `gpt-4o-mini`, `gpt-4.1` 系は `o200k_base`、従来GPT-4/GPT-3.5系は `cl100k_base` を使います。

注意: ChatGPT Web UIの隠れたシステムプロンプト、ツール、ファイル、画像処理などは外部から取得できません。

## ローカル実行

```bash
npm install
npm run dev
```

必要なもの:

```bash
cargo install wasm-pack
```

## 静的ビルド

```bash
npm install
npm run build
```

生成物は `dist/` に出ます。


## ファイル構成

- `src/lib.rs`: Rust/WASM側のtiktoken互換カウンター
- `web/main.js`: UI、テンプレート展開、CSV/JSON保存、状態復元
- `web/styles.css`: TOKN風デザイン
- `.github/workflows/deploy-pages.yml`: GitHub Pagesデプロイ

