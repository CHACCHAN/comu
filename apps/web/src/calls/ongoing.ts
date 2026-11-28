// 家の中で続いている通話（`GET /api/calls/ongoing`）を、画面に出す言葉に直す。React にも、ブラウザにも頼らない。
// 出すのは、「いまの様子」の面（screens/OngoingCalls.tsx）。
import type { Call } from "@comu/shared";
import { type Me, nameOf, presentParticipants, selfIn } from "./state";

/** その端末・人が、いましていること。 */
export type Activity = "talking" | "calling" | "broadcast";

export const ACTIVITY_WORDS: Record<Activity, string> = {
  talking: "通話中",
  calling: "呼び出し中",
  broadcast: "放送中",
};

/** 通話を、1 行で言う。`who` は「誰が、どことつないでいるか」、`activity` は、していること。 */
export type OngoingLine = { who: string; activity: Activity };

const unique = (names: string[]) => [...new Set(names)];

/**
 * - 通話中:     「キッチン と リビング と 田中 さん」（入っている全員）
 * - 呼び出し中: 「キッチン から リビング へ」
 * - 放送中:     「キッチン から リビング・寝室 へ」
 */
export function describeOngoing(call: Call): OngoingLine {
  const rows = presentParticipants(call);
  if (call.kind === "call" && call.status === "active") {
    const joined = rows.filter((p) => p.state === "joined");
    return { who: unique(joined.map(nameOf)).join(" と "), activity: "talking" };
  }
  const caller = rows.find((p) => p.role === "caller");
  const reached = rows.filter(
    (p) => p.role === "callee" && (p.state === "ringing" || p.state === "joined"),
  );
  // もう誰も残っていない時（終わる直前）は、呼んだ相手の全部を言う
  const callees = reached.length > 0 ? reached : rows.filter((p) => p.role === "callee");
  const from = caller ? nameOf(caller) : "";
  const to = unique(callees.map(nameOf)).join("・");
  return {
    who: `${from} から ${to} へ`,
    activity: call.kind === "broadcast" ? "broadcast" : "calling",
  };
}

/**
 * この画面から、途中から入れるか。
 * - `yes`: 入れる（始まっている通話。放送と、まだ誰も出ていない通話には、入れない）
 * - `inside`: 自分が、もう入っている（同じ人の、ほかの画面で）
 * - `no`: 入れない
 */
export function joinableBy(call: Call, me: Me | null): "yes" | "inside" | "no" {
  if (me === null || call.status === "ended") return "no";
  const self = selfIn(call, me);
  if (self?.state === "joined") return "inside";
  // 呼び出されている最中は、呼び出しの画面で出る
  if (self?.state === "ringing") return "no";
  return call.kind === "call" && call.status === "active" ? "yes" : "no";
}

/**
 * 端末・人の id から、いましていることを引く表（通話にいなければ、無い）。
 * 呼び出されているだけの相手は、「呼び出し中」。
 */
export function activitiesOf(calls: readonly Call[]): Map<string, Activity> {
  const found = new Map<string, Activity>();
  for (const call of calls) {
    if (call.status === "ended") continue;
    for (const p of presentParticipants(call)) {
      const id = p.deviceId ?? p.userId;
      if (id === null || (p.state !== "joined" && p.state !== "ringing")) continue;
      found.set(
        id,
        call.kind === "broadcast"
          ? "broadcast"
          : p.state === "joined" && call.status === "active"
            ? "talking"
            : "calling",
      );
    }
  }
  return found;
}
