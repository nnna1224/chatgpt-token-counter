# TOKN ChatGPT WASM Counter

ChatGPT / OpenAI Chat Completions向けのトークンカウンターです。UIは元のTOKNの構造を保ちつつ、カウント処理を **Rust + WebAssembly** に移し、GitHub Pages / Cloudflare Pages に置ける静的アプリにしています。

## 何を正確に数えるか

- 本文トークン: Rust crate `tiktoken` の OpenAI互換BPEでカウントします。
- Chatメッセージ構造: OpenAI Cookbook の `num_tokens_from_messages` と同じ考え方で、`system` / `user` メッセージの構造トークンを加算します。
- `gpt-4o`, `gpt-4o-mini`, `gpt-4.1` 系は `o200k_base`、従来GPT-4/GPT-3.5系は `cl100k_base` を使います。

注意: ChatGPT Web UIの隠れたシステムプロンプト、ツール、ファイル、画像処理などは外部から取得できません。論文では、対象モデル、encoding、本アプリのversion、保存した状態JSONを補足資料に含めることを推奨します。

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

## GitHub Pages

このリポジトリをGitHubに置き、Settings → Pages → Source を GitHub Actions にしてください。`.github/workflows/deploy-pages.yml` が `dist/` をPagesへ公開します。

## Cloudflare Pages

Build command:

```bash
npm install && cargo install wasm-pack && npm run build
```

Build output directory:

```bash
dist
```

Cloudflareのビルド環境にRustがない場合は、環境変数やビルドステップでRust toolchainを追加してください。

## ファイル構成

- `src/lib.rs`: Rust/WASM側のtiktoken互換カウンター
- `web/main.js`: UI、テンプレート展開、CSV/JSON保存、状態復元
- `web/styles.css`: TOKN風デザイン
- `.github/workflows/deploy-pages.yml`: GitHub Pagesデプロイ

## GPT-5 generation support

Version 0.2.0 adds GPT-5 generation model IDs to the model selector:

- `gpt-5.5`, `gpt-5.5-pro`
- `gpt-5.4`, `gpt-5.4-mini`, `gpt-5.4-nano`
- `gpt-5.3`, `gpt-5.2`, `gpt-5.1`
- `gpt-5`, `gpt-5-mini`, `gpt-5-nano`, `gpt-5-pro`
- `gpt-5-chat-latest`

All `gpt-5*` IDs are mapped to `o200k_base`. For paper reproducibility, export State JSON and report the model ID, encoding, app version, and commit/tag used for deployment.
