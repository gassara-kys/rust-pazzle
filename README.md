# HEX DRIFT

![HEX DRIFT — ころころ六角パズル](public/og.png)

矢印付きの六角タイルを盤外へ逃がす、ブラウザ向けの小さなパズルです。

- タイルは1クリックで矢印の方向へ盤外まで転がる
- 移動方向は縦2方向と斜め4方向の計6方向
- 方向ごとに色を固定（上=赤、下=黄、右上=青、右下=緑、左上=紫、左下=橙）
- タイルは色と矢印を保ったまま立体的に縦回転する
- 別のタイルにぶつかるとNG演出のあと元の位置へ戻る
- 盤外へ抜けるとタイルが消える
- ステージごとに盤面の輪郭や穴の位置が変化する
- 残りアクションが0の時点でタイルが残っているとゲームオーバー
- 移動・衝突・クリア時に効果音が鳴る

## 構成

| パッケージ | 役割 |
| --- | --- |
| `crates/game` | WorkerとTokioサーバーで共有するレベル生成 |
| `apps/server` | Docker・ローカル開発用のTokio/Axumサーバー |
| `apps/worker` | Cloudflare Workers本番エントリーポイント |
| `xtask` | Cargoだけで使える軽量タスクランナー |
| `public` | タイトル・ステージ選択・パズルのブラウザUIとアニメーション |

Cloudflare WorkersのWebAssembly環境ではTokioランタイムを起動できません。そのため、DockerではTokioを利用し、本番では`workers-rs`が提供するasync実行環境を利用します。パズル生成ロジックは両方から同じcrateを呼び出します。

## 必要なもの

- Rust 1.97以降
- Node.js 22以降（Cloudflare Wrangler用）
- Docker（Docker起動を使う場合）

## タスク

追加のタスクランナーは不要です。Cargoの`xtask`パターンを使います。

```bash
# ローカル起動（http://localhost:8787）
cargo task dev

# テスト
cargo task test

# format・clippy・テスト
cargo task check

# Docker起動
cargo task docker

# Cloudflare互換のローカル起動
cargo task worker-dev

# Cloudflare Workersへデプロイ
cargo task deploy
```

初回だけ、Worker向けツールを準備します。

```bash
cargo task setup
```

## Docker

```bash
docker compose up --build
```

`http://localhost:8787`を開いてください。

## Cloudflare Workers

`wrangler.toml`では静的ファイルをCloudflare Static Assetsから配信し、`/api/*`だけをRust Workerへルーティングします。

```bash
cargo task setup
cargo task worker-dev
cargo task deploy
```

デプロイ時にはWranglerがCloudflareへのログインを要求します。
