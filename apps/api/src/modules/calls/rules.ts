// 通話が「始まる・終わる」の決まり。DB も LiveKit も見ない（参加者の状態だけから決める）。
import type { CallEndReason, CallKind, CallParticipantState } from "@comu/shared";

export type RuleParticipant = {
  role: "caller" | "callee";
  state: CallParticipantState;
};

export type Verdict =
  /** 受ける側が入った。通話が始まる。 */
  | { status: "active" }
  | { status: "ended"; reason: CallEndReason }
  /** いまのまま続く。 */
  | null;

/**
 * 参加者の状態が変わった後で、終わっていない通話がどうなるかを決める。
 * `ringTimedOut` は、呼び出しの期限が過ぎたために変わった時だけ true（「出なかった」と「断った」を分ける）。
 */
export function judge(
  call: { kind: CallKind; status: "ringing" | "active" },
  participants: readonly RuleParticipant[],
  ringTimedOut: boolean,
): Verdict {
  const callerJoined = participants.some((p) => p.role === "caller" && p.state === "joined");
  const callees = participants.filter((p) => p.role === "callee");
  const someoneRinging = callees.some((p) => p.state === "ringing");

  if (call.status === "ringing") {
    // まだ誰も出ていない
    if (!callerJoined) return { status: "ended", reason: "cancelled" };
    if (callees.some((p) => p.state === "joined")) return { status: "active" };
    if (!someoneRinging) {
      return { status: "ended", reason: ringTimedOut ? "no_answer" : "declined" };
    }
    return null;
  }

  // 放送は、かけた側がいなくなったら終わる
  if (call.kind === "broadcast" && !callerJoined) return { status: "ended", reason: "hung_up" };
  // 残りが 1 台以下でも、まだ呼び出している相手がいる間は待つ
  const joined = participants.filter((p) => p.state === "joined").length;
  if (joined < 2 && !someoneRinging) return { status: "ended", reason: "hung_up" };
  return null;
}
