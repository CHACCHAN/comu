#!/usr/bin/env bash
# devcontainer の initializeCommand。ホスト側で、コンテナを作る前に毎回走る。
# .env が無ければ .env.example から作り、このマシンの LAN の IP を入れる。既にある .env には触らない。
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] && exit 0

ip=$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' || true)
sed "s/^COMU_DEV_HOST_IP=.*/COMU_DEV_HOST_IP=${ip:-127.0.0.1}/" .env.example > .env
echo "created .env (COMU_DEV_HOST_IP=${ip:-127.0.0.1})"
