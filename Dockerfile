# syntax=docker/dockerfile:1
# comu の本番のイメージ。1 つのイメージで、api（Hono + Bun）が、ビルド済みの画面（apps/web）も配る。
#   docker build -t comu .
# 動かすのに要る環境変数は apps/api/src/platform/env.ts。DB の migration は、同じイメージで
#   bun --bun prisma migrate deploy
# を流す（Helm のチャートが、api を起こす前に流す）。
# 絵の特徴を取るモデル（VISION_MODEL_PATH の ONNX。車が家にあるか）は、イメージに入れない（大きく、ライセンスも別）。
# 動かす所で、ボリュームで渡す。入っているのは、動かす仕組み（onnxruntime-node・sharp）だけ。
ARG BUN_VERSION=1.4.5

FROM oven/bun:${BUN_VERSION}-slim AS base
WORKDIR /comu

# ---- 依存を入れるのに要るファイルだけ（ソースを直しても、依存の層を作り直さないように）
FROM base AS manifests
COPY package.json bun.lock ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/tablet/package.json apps/tablet/
COPY packages/shared/package.json packages/shared/
COPY packages/fake-oidc/package.json packages/fake-oidc/
COPY packages/fake-home-assistant/package.json packages/fake-home-assistant/
COPY packages/fake-llm/package.json packages/fake-llm/
# 依存を入れた後に Prisma の client を作る（直下の package.json の postinstall）ので、schema も要る
COPY apps/api/prisma7.config.ts apps/api/
COPY apps/api/prisma apps/api/prisma

# ---- 画面をビルドする（開発用の依存も要る）
FROM manifests AS build
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
COPY apps/web apps/web
RUN bun run build

# ---- 動かすのに要る依存だけ（api と、api が使う shared）
FROM manifests AS runtime-deps
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production --filter '@comu/api'
# Prisma の client（apps/api/src/generated/prisma）を作る。絞って入れた時は、postinstall が走らないので、ここで作る
RUN cd apps/api && bun --bun prisma generate
# ONNX Runtime（onnxruntime-node）は、全部の OS と CPU の実行ファイルを持って来る（約 300 MB）。
# このイメージで使う物（Linux の、この CPU）だけを残す
RUN arch="$(uname -m | sed -e 's/x86_64/x64/' -e 's/aarch64/arm64/')" \
    && bin="$(echo node_modules/.bun/onnxruntime-node@*/node_modules/onnxruntime-node/bin/napi-v*)" \
    && test -f "$bin/linux/$arch/onnxruntime_binding.node" \
    && rm -rf "$bin/darwin" "$bin/win32" \
    && find "$bin/linux" -mindepth 1 -maxdepth 1 -type d ! -name "$arch" -exec rm -rf {} +

# ---- 本番のイメージ
FROM base AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    WEB_DIST=/comu/apps/web/dist \
    # Prisma の CLI（migration）が、外へ版を問い合わせないようにする
    CHECKPOINT_DISABLE=1
COPY --from=runtime-deps /comu/node_modules node_modules
COPY --from=runtime-deps /comu/apps/api apps/api
COPY --from=runtime-deps /comu/packages/shared packages/shared
COPY package.json tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
COPY --from=build /comu/apps/web/dist apps/web/dist

# root では動かさない（oven/bun のイメージにいる利用者。uid 1000）
USER bun
WORKDIR /comu/apps/api
EXPOSE 3000
CMD ["bun", "src/index.ts"]
