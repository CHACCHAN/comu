#!/usr/bin/env bash
# ui/ の外（画面のファイル）に書かれた「見た目の class」を数える。
# 見た目は ui/ の部品に置き、画面は並べるだけにする（SKILL.md の手順 3）。この数は、増やさず、減らす。
#
#   bash .claude/skills/comu-screen/scripts/visual-classes.sh          多いファイルから 20
#   bash .claude/skills/comu-screen/scripts/visual-classes.sh screens  その字を含むファイルだけ
set -euo pipefail

cd "$(git rev-parse --show-toplevel)/apps/web/src"

DIRS=(screens entry kiosk client calls cameras alerts realtime sound-panel)
VISUAL='(^|[ "`:])(bg|border|shadow|rounded|ring|outline)-[a-zA-Z0-9[]|(^|[ "`:])text-(sm|base|lg|xl|[2-6]xl|\[)|(^|[ "`:])font-(display|bold|extrabold|black|medium)'
SHRINK='max-(sm|md|lg):'

count() { grep -rhoE "$1" "${DIRS[@]}" --include='*.tsx' 2>/dev/null | wc -l; }

echo "見た目の class（ui/ の外）: $(count "$VISUAL")"
echo "縮めて直している所（max-sm:・max-md:・max-lg:）: $(count "$SHRINK")"
echo "その場の値（-[…]）: $(count '[a-z]-\[[^]]+\]')"
echo
echo "ファイルごと（見た目の class）:"
grep -roE "$VISUAL" "${DIRS[@]}" --include='*.tsx' 2>/dev/null |
  cut -d: -f1 | sort | uniq -c | sort -rn |
  { if [ $# -gt 0 ]; then grep -- "$1" || true; else head -20; fi; }
