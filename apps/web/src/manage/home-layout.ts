// ホームの配置を、動かす・大きさを変える・足す・外す時の決まり（画面に触らない所。`HomeLayoutDialog` が使う）。
// ます目の上で、物どうしは重ならない。初めの配置は、ます目を使い切っているので、
// 動かす時は「入れ替える」、大きくする時は「隣を、その分だけ小さくする」で、手数を少なくする。
import {
  DEFAULT_HOME_LAYOUT,
  HOME_GRID,
  HOME_WIDGET_KINDS,
  HOME_WIDGET_MIN,
  type HomeLayout,
  type HomeWidget,
  type HomeWidgetKind,
  homeLayoutProblem,
  homeWidgetsOverlap,
} from "@comu/shared";

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const find = (layout: HomeLayout, kind: HomeWidgetKind) =>
  layout.find((widget) => widget.kind === kind);

/** 重なっている広さ（ますの数）。 */
function overlapArea(a: HomeWidget, b: HomeWidget): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

const fits = (widget: HomeWidget, w: number, h: number) =>
  w >= HOME_WIDGET_MIN[widget.kind].w && h >= HOME_WIDGET_MIN[widget.kind].h;

/** 並びを、決まった順（置ける物の順）にそろえる。保存する時も、比べる時も、同じ形になる。 */
function ordered(layout: HomeLayout): HomeLayout {
  return [...layout].sort(
    (a, b) => HOME_WIDGET_KINDS.indexOf(a.kind) - HOME_WIDGET_KINDS.indexOf(b.kind),
  );
}

const valid = (layout: HomeLayout) => (homeLayoutProblem(layout) === null ? ordered(layout) : null);

/**
 * 物を、左上が (x, y) になる所へ動かす（大きさは、そのまま。はみ出す分は、端で止める）。
 * 空いていれば、そこへ置く。ほかの物の上なら、いちばん多く重なる物と、場所と大きさを入れ替える。
 * 置けない時（入れ替えると、どちらかが小さすぎる・3 つ以上に重なる）は null。
 */
export function moveWidget(
  layout: HomeLayout,
  kind: HomeWidgetKind,
  x: number,
  y: number,
): HomeLayout | null {
  const moving = find(layout, kind);
  if (moving === undefined) return null;
  const target: HomeWidget = {
    ...moving,
    x: clamp(x, 0, HOME_GRID.columns - moving.w),
    y: clamp(y, 0, HOME_GRID.rows - moving.h),
  };
  const others = layout.filter((widget) => widget.kind !== kind);
  const under = others
    .filter((other) => homeWidgetsOverlap(target, other))
    .sort((a, b) => overlapArea(target, b) - overlapArea(target, a))[0];
  if (under === undefined) return valid([...others, target]);

  if (!fits(moving, under.w, under.h) || !fits(under, moving.w, moving.h)) return null;
  const { x: ux, y: uy, w: uw, h: uh } = under;
  return valid([
    ...others.filter((other) => other !== under),
    { ...moving, x: ux, y: uy, w: uw, h: uh },
    { ...under, x: moving.x, y: moving.y, w: moving.w, h: moving.h },
  ]);
}

/**
 * 物の大きさを、幅 w・高さ h に変える（左上は、そのまま。小さすぎ・はみ出しは、端で止める）。
 * 右や下の物に重なる時は、その物を、重なる分だけ小さくする。小さくできない時は null。
 */
export function resizeWidget(
  layout: HomeLayout,
  kind: HomeWidgetKind,
  w: number,
  h: number,
): HomeLayout | null {
  const before = find(layout, kind);
  if (before === undefined) return null;
  const min = HOME_WIDGET_MIN[kind];
  const after: HomeWidget = {
    ...before,
    w: clamp(w, min.w, HOME_GRID.columns - before.x),
    h: clamp(h, min.h, HOME_GRID.rows - before.y),
  };
  const right = after.x + after.w;
  const bottom = after.y + after.h;
  const next: HomeWidget[] = [after];
  for (const other of layout) {
    if (other.kind === kind) continue;
    if (!homeWidgetsOverlap(after, other)) {
      next.push(other);
      continue;
    }
    // 右にあった物は左の端を、下にあった物は上の端を、押して縮める
    const choices: HomeWidget[] = [];
    if (other.x >= before.x + before.w) {
      choices.push({ ...other, x: right, w: other.x + other.w - right });
    }
    if (other.y >= before.y + before.h) {
      choices.push({ ...other, y: bottom, h: other.y + other.h - bottom });
    }
    const pushed = choices
      .filter((choice) => fits(choice, choice.w, choice.h))
      .sort((a, b) => b.w * b.h - a.w * a.h)[0];
    if (pushed === undefined) return null;
    next.push(pushed);
  }
  return valid(next);
}

/** 物を外す。 */
export function removeWidget(layout: HomeLayout, kind: HomeWidgetKind): HomeLayout {
  return layout.filter((widget) => widget.kind !== kind);
}

/**
 * 外してあった物を、空いている所へ置く。上から・左から探して、初めに入る所へ、入るだけ大きく
 * （初めの配置の大きさまで）置く。空きが無い時は null。
 */
export function addWidget(layout: HomeLayout, kind: HomeWidgetKind): HomeLayout | null {
  if (find(layout, kind) !== undefined) return null;
  const min = HOME_WIDGET_MIN[kind];
  const wish = DEFAULT_HOME_LAYOUT.find((widget) => widget.kind === kind) ?? min;
  const free = (candidate: HomeWidget) =>
    candidate.x + candidate.w <= HOME_GRID.columns &&
    candidate.y + candidate.h <= HOME_GRID.rows &&
    !layout.some((other) => homeWidgetsOverlap(candidate, other));
  for (let y = 0; y + min.h <= HOME_GRID.rows; y++) {
    for (let x = 0; x + min.w <= HOME_GRID.columns; x++) {
      let placed: HomeWidget = { kind, x, y, w: min.w, h: min.h };
      if (!free(placed)) continue;
      while (placed.w < wish.w && free({ ...placed, w: placed.w + 1 })) {
        placed = { ...placed, w: placed.w + 1 };
      }
      while (placed.h < wish.h && free({ ...placed, h: placed.h + 1 })) {
        placed = { ...placed, h: placed.h + 1 };
      }
      return ordered([...layout, placed]);
    }
  }
  return null;
}

/** 2 つの配置が、同じか。 */
export function sameLayout(a: HomeLayout, b: HomeLayout): boolean {
  return JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));
}

/** 物の場所を、言葉にする（読み上げ・確かめ用）: 「左から 1・上から 4、幅 4・高さ 5」。 */
export function placeText(widget: HomeWidget): string {
  return `左から ${widget.x + 1}・上から ${widget.y + 1}、幅 ${widget.w}・高さ ${widget.h}`;
}
