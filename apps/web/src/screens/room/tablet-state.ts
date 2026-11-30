// 部屋の面の、タブレット 1 台の様子（カードの大きな 1 言・押せない時の理由・いつからつながらないか）。
// React にも、ブラウザにも頼らない。
import type { Activity } from "../../calls/ongoing";

type Presence = "online" | "offline" | "unknown";

/**
 * - `self`:     この画面を出しているタブレット自身（自分は呼べない）
 * - `activity`: 通話中・呼び出し中・放送中（終わるまで呼べない。音は鳴らせる）
 * - `callable`: 呼べる
 * - `offline`:  つながっていない
 * - `unknown`:  サーバーとつながっていないので、分からない
 * - `waiting`:  サーバーに聞いている途中（開いた直後）。何も言わずに待つ
 */
export type TabletState =
  | { kind: "self" }
  | { kind: "activity"; activity: Activity }
  | { kind: "callable" }
  | { kind: "offline" }
  | { kind: "unknown" }
  | { kind: "waiting" };

export function tabletStateOf({
  self,
  presence,
  activity,
  lost,
}: {
  self: boolean;
  presence: Presence;
  activity: Activity | null;
  /** サーバーとの合図が切れている。古い様子は言わない。 */
  lost: boolean;
}): TabletState {
  if (self) return { kind: "self" };
  if (lost) return { kind: "unknown" };
  if (activity !== null) return { kind: "activity", activity };
  if (presence === "online") return { kind: "callable" };
  if (presence === "offline") return { kind: "offline" };
  return { kind: "waiting" };
}

/** その様子で、「音」（効果音）を鳴らせるか。つながっているほかのタブレットなら、通話の途中でも鳴らせる。 */
export function canSoundOf(state: TabletState): boolean {
  return state.kind === "callable" || state.kind === "activity";
}

/** 「呼ぶ」を押せない時の理由（カードに出す短い 1 行）。押せる時と、待っている間は null。 */
export function callReasonOf(state: TabletState): string | null {
  switch (state.kind) {
    case "self":
      return "自分は呼べません";
    case "activity":
      return "終わると、呼べます";
    case "offline":
      return "つながると、呼べます";
    // 分からない時は、下の帯に「サーバーとつながっていません」が出るので、カードでは言わない
    case "unknown":
    case "callable":
    case "waiting":
      return null;
  }
}

/**
 * つながらなくなった時を、短く言う（「18:40 から」「昨日から」「3 日前から」「11月2日から」）。
 * 今日なら時刻、それより前は暦の日で数える。1 度もつながっていない端末は null（言わない）。
 */
export function offlineSinceShort(
  lastSeenAt: string | null,
  now: number = Date.now(),
): string | null {
  if (lastSeenAt === null) return null;
  const then = Date.parse(lastSeenAt);
  if (Number.isNaN(then)) return null;
  const seen = new Date(then);
  const days = Math.round((startOfDay(now) - startOfDay(then)) / DAY);
  // 端末の時計が少し進んでいても、今日にする
  if (days <= 0) return `${seen.getHours()}:${String(seen.getMinutes()).padStart(2, "0")} から`;
  if (days === 1) return "昨日から";
  if (days < 7) return `${days} 日前から`;
  return `${seen.getMonth() + 1}月${seen.getDate()}日から`;
}

const DAY = 24 * 60 * 60_000;

function startOfDay(time: number): number {
  return new Date(time).setHours(0, 0, 0, 0);
}
