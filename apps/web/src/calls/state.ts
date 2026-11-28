// 通話の「いま、どの画面か」を決める決まり。React にも、ブラウザにも頼らない。
//
//   この画面（タブ）がしていること（`Local`）と、サーバーから届いた通話（合図・取り直し）から、
//   次にすること（`Decision`）を決める。実際に鳴らす・つなぐ・切るのは controller.ts。
//
// 同じ利用者が 2 つのタブを開いている時は、かけたタブだけが通話を出す。
// かけていないタブは、自分が「かけた側」の通話の合図を、見なかったことにする。
import type { Call, CallParticipant, Principal } from "@comu/shared";

/** 通話の中で自分を見つけるための、送り主の印。 */
export type Me = { kind: "user" | "device"; id: string };

export function meOf(principal: Principal | null | undefined): Me | null {
  if (!principal) return null;
  return principal.kind === "user"
    ? { kind: "user", id: principal.userId }
    : { kind: "device", id: principal.deviceId };
}

const isLive = (p: CallParticipant) => p.state === "ringing" || p.state === "joined";

/** 後から足された行（参加者の id は、足した順に大きくなる）。 */
const later = (a: CallParticipant, b: CallParticipant) => (b.id > a.id ? b : a);

/**
 * 通話の中の自分。いなければ null。
 * 途中から入り直すと、同じ端末・人の行が 2 つ以上になる（前の行は「出なかった・切った」のまま残る）。
 * いまの自分は、呼び出されている・入っている行。無ければ、いちばん後に足された行。
 */
export function selfIn(call: Call, me: Me): CallParticipant | null {
  const mine = call.participants.filter(
    (p) => (me.kind === "user" ? p.userId : p.deviceId) === me.id,
  );
  return mine.find(isLive) ?? (mine.length > 0 ? mine.reduce(later) : null);
}

/**
 * 画面に出すための、参加者の並び。同じ端末・人の行は、いまの 1 行だけにする
 * （入り直した相手が、「切った」と「通話中」の 2 つで出ないように）。並びの順は、元のまま。
 */
export function presentParticipants(call: Call): CallParticipant[] {
  const current = new Map<string, CallParticipant>();
  for (const p of call.participants) {
    const key = p.deviceId ?? p.userId ?? p.id;
    const held = current.get(key);
    if (held === undefined) current.set(key, p);
    else if (isLive(held) !== isLive(p)) current.set(key, isLive(p) ? p : held);
    else current.set(key, later(held, p));
  }
  const kept = new Set(current.values());
  return kept.size === call.participants.length
    ? call.participants
    : call.participants.filter((p) => kept.has(p));
}

/** 相手の呼び名。端末は部屋の名前、人は「〇〇 さん」。 */
export function nameOf(participant: CallParticipant): string {
  if (participant.roomName !== null) return participant.roomName;
  return participant.userId !== null ? `${participant.name} さん` : participant.name;
}

const STATUS_RANK = { ringing: 0, active: 1, ended: 2 } as const;
const STATE_RANK = { ringing: 0, joined: 1, declined: 2, missed: 2, left: 2 } as const;

/**
 * 通話がどこまで進んだか。通話の状態は後戻りしないので、同じ通話の 2 つの写しは、この数で新旧が分かる。
 * （合図は WebSocket、返事は HTTP で届くので、順番が入れ替わることがある）
 * 途中から入った参加者は、新しい行として足される（前の行は戻らない）ので、足されるたびに、数は増える。
 */
export function progressOf(call: Call): number {
  return (
    STATUS_RANK[call.status] * 1_000 +
    call.participants.reduce((sum, p) => sum + STATE_RANK[p.state], 0)
  );
}

/** 同じ通話の、持っている写しと届いた写しのうち、新しい方。同じなら、届いた方。 */
export function latestOf(held: Call, arrived: Call): Call {
  return progressOf(arrived) >= progressOf(held) ? arrived : held;
}

/** この画面（タブ）が、いましていること。 */
export type Local =
  | { phase: "idle" }
  /**
   * かけている途中（`POST /api/calls` の返事を待っている）。通話の id は、まだ分からない。
   * 途中から入ろうとしている間（`POST /api/calls/:id/join` の返事を待っている）も、これ。
   */
  | { phase: "starting" }
  /** 呼び出されている。人が出るのを待っている。 */
  | { phase: "incoming"; call: Call }
  /** 出ている途中（`answer` の返事を待っている）。 */
  | { phase: "joining"; call: Call }
  /** この画面が、映像と音声をつないでいる（かけた・出た）。 */
  | { phase: "in"; call: Call };

/** 通話の画面の種類。 */
export type Screen =
  /** 相手を呼び出している（かけた側・まだ誰も出ていない）。 */
  | "outgoing"
  /** 呼び出されている。 */
  | "incoming"
  /** 出ている途中。 */
  | "joining"
  /** 通話中。 */
  | "talking"
  /** 放送している（かけた側）。 */
  | "broadcasting"
  /** 放送を聞いている（受けた側）。 */
  | "listening";

/** いましていることから、出す画面を決める。何も出さない時は null。 */
export function screenOf(local: Local, me: Me): Screen | null {
  if (local.phase === "idle" || local.phase === "starting") return null;
  if (local.phase === "incoming") return "incoming";
  if (local.phase === "joining") return "joining";
  const self = selfIn(local.call, me);
  if (self === null) return null;
  if (local.call.kind === "broadcast") {
    return self.role === "caller" ? "broadcasting" : "listening";
  }
  return self.role === "caller" && local.call.status === "ringing" ? "outgoing" : "talking";
}

/** 通話が終わった時に、少しの間だけ出す知らせ。 */
export type EndNote = { text: string; tone: "plain" | "danger" };

const plain = (text: string): EndNote => ({ text, tone: "plain" });

export const NOTE = {
  failed: {
    text: "うまくつながりませんでした。少し待ってから、もう一度試してください。",
    tone: "danger",
  },
  lost: { text: "接続が切れたので、通話を終わりました。", tone: "danger" },
  alreadyOver: plain("この呼び出しは、もう終わっていました。"),
  ringOver: plain("呼び出しが終わりました。"),
  callOver: plain("通話が終わりました。"),
  broadcastOver: plain("放送が終わりました。"),
} as const satisfies Record<string, EndNote>;

/** 受ける側を、部屋の名前（無ければ端末の名前）で呼ぶ。同じ部屋の端末は、まとめる。 */
export function calleeNames(call: Call): string[] {
  const names = call.participants
    .filter((p) => p.role === "callee")
    .map((p) => p.roomName ?? p.name);
  return [...new Set(names)];
}

/** 終わった通話について、自分に出す知らせ。 */
export function endNoteOf(call: Call, self: CallParticipant): EndNote {
  const broadcast = call.kind === "broadcast";
  const over = broadcast ? NOTE.broadcastOver : NOTE.callOver;
  if (call.status !== "ended") {
    // 通話は続いているが、自分は外れた（呼び出しの間に出なかった・切れた）
    return self.state === "ringing" || self.state === "missed" ? NOTE.ringOver : over;
  }
  if (call.endReason === "failed") return NOTE.failed;
  if (call.endReason === "hung_up") return over;
  if (self.role === "callee") {
    if (call.endReason === "cancelled") return plain("呼び出しは、取り消されました。");
    return broadcast ? over : NOTE.ringOver;
  }
  const names = calleeNames(call);
  const who = names.length === 1 ? `${names[0]}は、` : "どの部屋も、";
  if (call.endReason === "cancelled") {
    return plain(broadcast ? "放送をやめました。" : "呼び出しをやめました。");
  }
  if (broadcast) return plain("放送は、どこにも届きませんでした。");
  if (call.endReason === "declined") return plain(`${who}いまは出られないそうです。`);
  return plain(`${who}出ませんでした。`);
}

/** 入っていた通話・放送が、終わっていた時の知らせ（終わった理由は、分からない）。 */
function overNote(call: Call): EndNote {
  return call.kind === "broadcast" ? NOTE.broadcastOver : NOTE.callOver;
}

/** 次にすること。 */
export type Decision =
  | { do: "ignore" }
  /** かけている途中に届いた、自分の通話かもしれない合図。返事が来るまで取っておく。 */
  | { do: "keep"; call: Call }
  /** 呼び出しを出す（自動で出る端末は、そのまま出る）。 */
  | { do: "ring"; call: Call }
  /** 出している通話を、新しい写しに置き換える。 */
  | { do: "update"; call: Call }
  /** 出している通話を片付ける。`note` があれば、少しの間だけ出す。 */
  | { do: "finish"; call: Call; note: EndNote | null }
  /** サーバーでは入ったままだが、この画面はつないでいない通話。持ち主のいない通話なら、切る。 */
  | { do: "orphan"; callId: string };

const IGNORE: Decision = { do: "ignore" };

/**
 * 合図（`{ type: "call" }`）が届いた時。
 * `closed` は、この画面がもう片付けた通話（切った・断った・終わった）。その合図は、もう見ない。
 */
export function decideOnEvent(
  local: Local,
  call: Call,
  me: Me,
  closed: ReadonlySet<string>,
): Decision {
  const self = selfIn(call, me);
  if (self === null || closed.has(call.id)) return IGNORE;

  if (local.phase === "idle") {
    // 鳴らすのは、自分が呼び出されている時だけ。
    // 自分がかけた側の通話は、ほかのタブがかけたもの（この画面は、かけていない）
    return call.status !== "ended" && self.role === "callee" && self.state === "ringing"
      ? { do: "ring", call }
      : IGNORE;
  }
  if (local.phase === "starting") {
    // かけた通話か、途中から入った通話（どちらも、自分は、もう入っている）
    return self.role === "caller" || self.state === "joined" ? { do: "keep", call } : IGNORE;
  }
  // ほかの通話の合図は、いまの通話が終わるまで見ない
  if (call.id !== local.call.id) return IGNORE;
  const latest = latestOf(local.call, call);
  if (latest !== call) return IGNORE;

  if (call.status === "ended") return { do: "finish", call, note: endNoteOf(call, self) };

  if (local.phase === "incoming") {
    if (self.state === "ringing") return { do: "update", call };
    // 同じ端末の別の画面が出た・断った時は、黙って片付ける。出ないまま終わった時は、知らせる
    return { do: "finish", call, note: self.state === "missed" ? endNoteOf(call, self) : null };
  }
  if (local.phase === "joining") {
    return self.state === "ringing" || self.state === "joined"
      ? { do: "update", call }
      : { do: "finish", call, note: endNoteOf(call, self) };
  }
  return self.state === "joined"
    ? { do: "update", call }
    : { do: "finish", call, note: endNoteOf(call, self) };
}

/**
 * 画面を開いた時・合図がつながり直した時に、`GET /api/calls/current` の返事（`current`）と照らす。
 *   まだ呼び出されている → 呼び出しの画面を取り戻す
 *   入ったままなのに、この画面がつないでいない → 持ち主がいなければ、切る（`orphan`）
 */
export function decideOnRestore(
  local: Local,
  current: Call | null,
  me: Me,
  closed: ReadonlySet<string>,
): Decision {
  // 返事を待っている途中は、その返事に任せる
  if (local.phase === "starting" || local.phase === "joining") return IGNORE;

  const self = current === null ? null : selfIn(current, me);
  if (current === null || self === null) {
    if (local.phase === "idle") return IGNORE;
    // つながっていない間に、終わっていた
    return {
      do: "finish",
      call: local.call,
      note: local.phase === "incoming" ? NOTE.ringOver : overNote(local.call),
    };
  }

  if (local.phase !== "idle" && local.call.id === current.id) {
    const call = latestOf(local.call, current);
    if (local.phase === "incoming" && self.state !== "ringing") {
      return { do: "finish", call, note: null };
    }
    return { do: "update", call };
  }

  if (local.phase === "in") {
    // サーバーは別の通話だと言っている。この画面の通話は、もう無い
    return { do: "finish", call: local.call, note: overNote(local.call) };
  }
  if (self.state === "ringing" && self.role === "callee") {
    return closed.has(current.id) ? IGNORE : { do: "ring", call: current };
  }
  if (self.state === "joined") return { do: "orphan", callId: current.id };
  return IGNORE;
}
