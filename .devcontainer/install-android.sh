#!/usr/bin/env bash
# タブレットの APK（apps/tablet）を作る道具を入れる: JDK と Android SDK。root で動かす。
# Dockerfile が、開発コンテナを作る時に 1 回流す。作り直さずに今のコンテナへ足す時は:
#   sudo bash .devcontainer/install-android.sh
set -euo pipefail

ANDROID_HOME=${ANDROID_HOME:-/opt/android-sdk}
# Android の command line tools（sdkmanager）。版を上げる時は、URL と SHA-256 を一緒に変える
CMDLINE_TOOLS_URL=https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip
CMDLINE_TOOLS_SHA256=7ec965280a073311c339e571cd5de778b9975026cfcbe79f2b1cdcb1e15317ee
# Capacitor の Android プロジェクト（apps/tablet/android/variables.gradle）の compileSdk と合わせる
ANDROID_PLATFORM=android-36
ANDROID_BUILD_TOOLS=36.0.0

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends openjdk-21-jdk-headless unzip
rm -rf /var/lib/apt/lists/*

if [ ! -x "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" ]; then
  zip=$(mktemp --suffix=.zip)
  curl -fsSL -o "$zip" "$CMDLINE_TOOLS_URL"
  echo "$CMDLINE_TOOLS_SHA256  $zip" | sha256sum -c -
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  unzip -q "$zip" -d "$ANDROID_HOME/cmdline-tools"
  mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
  rm -f "$zip"
fi

sdkmanager="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
# 使用許諾に同意する（yes は、相手が先に閉じると失敗で終わるので、pipefail をここだけ外す）
set +o pipefail
yes | "$sdkmanager" --licenses > /dev/null
set -o pipefail
"$sdkmanager" --install "platform-tools" "platforms;$ANDROID_PLATFORM" "build-tools;$ANDROID_BUILD_TOOLS" > /dev/null

# 開発の利用者（vscode）が、Gradle から足りない部品を足せるようにする
chmod -R a+rwX "$ANDROID_HOME"
echo "android sdk: $ANDROID_HOME ($ANDROID_PLATFORM, build-tools $ANDROID_BUILD_TOOLS)"
