# comu の開発コンテナ（devcontainer 専用）。本番のイメージは別に作る（docs/plan.md のフェーズ 6）。
# ここに入れるのは OS のパッケージと、タブレットの APK を作る道具（JDK・Android SDK）。
# 言語とツール（Bun・Node・Helm）は devcontainer.json の features で足す。
FROM mcr.microsoft.com/devcontainers/base:trixie

# psql・redis-cli: compose の postgres・redis を中から調べるため
# fonts-noto-cjk: 画面の試験（Playwright）で、日本語を Android のタブレットと同じ書体で描くため
RUN apt-get update \
  && apt-get install -y --no-install-recommends postgresql-client redis-tools fonts-noto-cjk \
  && rm -rf /var/lib/apt/lists/*

# タブレットの APK（apps/tablet）を作る道具: JDK と Android SDK（sdkmanager・adb・ビルドの部品）
ENV ANDROID_HOME=/opt/android-sdk
ENV PATH=$PATH:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin
COPY install-android.sh /tmp/install-android.sh
RUN bash /tmp/install-android.sh && rm /tmp/install-android.sh
