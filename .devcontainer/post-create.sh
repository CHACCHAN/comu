#!/usr/bin/env bash
# devcontainer の postCreateCommand。コンテナを作った直後に、中で 1 回走る。
set -euo pipefail
cd /comu

if [ -f package.json ]; then
  # 依存を入れる（postinstall が Prisma の client も作る）。続けて、開発の DB を最新の migration に合わせる
  bun install
  bun run --filter '@comu/api' db:deploy
  # 開発の Home Assistant を整える（持ち主・api のトークン・仮想のカメラ）。できなくても、コンテナは作る
  bun .devcontainer/homeassistant/setup.ts || echo "Home Assistant を整えられませんでした。後で bun .devcontainer/homeassistant/setup.ts を走らせてください"
  # 画面を確かめるためのブラウザ（Playwright の Chromium と、その OS の依存）
  (cd apps/web && sudo env "PATH=$PATH" bunx playwright install-deps chromium && bunx playwright install chromium)
fi
