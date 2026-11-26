# comu の開発コンテナ（devcontainer 専用）。本番のイメージは別に作る（docs/plan.md のフェーズ 6）。
# ここに入れるのは OS のパッケージだけ。言語とツール（Bun・Node・Helm）は devcontainer.json の features で足す。
FROM mcr.microsoft.com/devcontainers/base:trixie

# psql・redis-cli: compose の postgres・redis を中から調べるため
# fonts-noto-cjk: 画面の試験（Playwright）で、日本語を Android のタブレットと同じ書体で描くため
RUN apt-get update \
  && apt-get install -y --no-install-recommends postgresql-client redis-tools fonts-noto-cjk \
  && rm -rf /var/lib/apt/lists/*
