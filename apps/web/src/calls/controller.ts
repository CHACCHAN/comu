// 通話の進行役。合図・api の返事・人の操作を受けて、鳴らす・つなぐ・切る。
// React には頼らない（画面とのつなぎは CallProvider）。決まりは state.ts にあり、ここは手を動かす所。
//
//   かける:  start → POST /api/calls → 映像・音声をつなぐ
//   途中から入る: join → POST /api/calls/:id/join → 映像・音声をつなぐ（家の中で続いている通話に、後から入る）
//   受ける:  合図 → 呼び出し音 → answer（自動で出る端末は、合図が届いたらすぐ）→ つなぐ
//   終わる:  切る・断る・相手が切った（合図）・接続が切れた
//   取り戻す: 合図がつながるたびに GET /api/calls/current と照らす
//
// 借りるもの（api・LiveKit・音・ほかのタブとの連絡・タイマー）は `CallDeps` で受け取る。試験では作り物を渡す。
import type { Call, CallMedia, CallParticipant, StartCallRequest } from "@comu/shared";
import { ApiError, isApiError } from "../api";
import type { CallsApi } from "./api";
import type { MediaSession } from "./media";
import type { CallSounds } from "./sounds";
import {
  type Decision,
  decideOnEvent,
  decideOnRestore,
  type EndNote,
  endNoteOf,
  type Local,
  latestOf,
  type Me,
  NOTE,
  presentParticipants,
  screenOf,
  selfIn,
} from "./state";
import type { TabClaims } from "./tabs";

export type CallDeps = {
  api: CallsApi;
  openMedia: (media: CallMedia) => MediaSession;
  sounds: CallSounds;
  tabs: TabClaims;
  setTimeout: (run: () => void, ms: number) => unknown;
  clearTimeout: (timer: unknown) => void;
  now: () => number;
};

/** 画面に出すもの。 */
export type CallView =
  | { screen: "none"; starting: boolean }
  | { screen: "ended"; note: EndNote }
  | {
      screen: "incoming";
      call: Call;
      self: CallParticipant;
      /** 「出る」が届かなかった時の、失敗の `code`。 */
      problem: string | null;
    }
  | { screen: "joining"; call: Call; self: CallParticipant; auto: boolean }
  | {
      screen: "outgoing" | "talking" | "broadcasting" | "listening";
      call: Call;
      self: CallParticipant;
      session: MediaSession;
      /** 人が出るのを待たずに、ひとりでに入った。 */
      auto: boolean;
    };

export type CallController = {
  getView: () => CallView;
  subscribe: (listener: () => void) => () => void;
  /** 送り主が決まった・変わった・いなくなった。通話の途中なら、切る。 */
  setMe: (me: Me | null) => void;
  /** かける。断られた時は `ApiError` を投げる（画面が、理由を出す）。 */
  start: (request: StartCallRequest) => Promise<void>;
  /** 家の中で続いている通話に、途中から入る。断られた時は `ApiError` を投げる。 */
  join: (callId: string) => Promise<void>;
  answer: () => void;
  decline: () => void;
  /** 切る。まだ誰も出ていない時は、呼び出しをやめる。 */
  hangUp: () => void;
  dismissNote: () => void;
  /** 合図（`{ type: "call" }`）が届いた。 */
  onCallEvent: (call: Call) => void;
  /** 合図がつながった（`hello`）。サーバーの「いまの通話」と照らす。 */
  restore: () => Promise<void>;
  /** ページを閉じる・離れる。通話の途中なら、切る（返事は待てない）。 */
  onPageHide: () => void;
  /** ほかのタブからの「その通話を持っているか」に答え始める。返る関数で、やめる。 */
  attach: () => () => void;
};

/** 終わった知らせを出しておく長さ。 */
export const NOTE_MS = 5_000;
/** 呼び出しの期限（`ringUntil`）を過ぎても合図が来ない時に、サーバーへ確かめるまでの余裕。 */
const RING_CHECK_GRACE_MS = 2_000;
const RING_CHECK_AGAIN_MS = 5_000;
const RING_CHECK_MAX_MS = 120_000;
/**
 * サーバーが映像・音声の部屋を閉じてから、終わりの合図（終わった理由が入っている）を待つ長さ。
 * 来なければ、サーバーに確かめる。
 */
export const ROOM_CLOSED_GRACE_MS = 1_500;
/** 片付けた通話の id を覚えておく数。 */
const CLOSED_KEPT = 30;

const NONE: CallView = { screen: "none", starting: false };
const STARTING: CallView = { screen: "none", starting: true };

export function createCallController(deps: CallDeps): CallController {
  let me: Me | null = null;
  let local: Local = { phase: "idle" };
  let session: MediaSession | null = null;
  let unwatchSession: (() => void) | null = null;
  let auto = false;
  let problem: string | null = null;
  let note: EndNote | null = null;
  let noteTimer: unknown = null;
  let ringCheckTimer: unknown = null;
  let roomClosedTimer: unknown = null;
  /** いま鳴っている音（呼び出し音か、呼び出し中の音）と、それを止める関数。 */
  let sound: { kind: "ring" | "ringback"; stop: () => void } | null = null;
  /** かけている途中に届いた合図（通話の id ごとに、いちばん新しいもの）。 */
  const kept = new Map<string, Call>();
  /** この画面が、もう片付けた通話。 */
  const closed = new Set<string>();
  /**
   * この画面が、入った（入ろうとした）通話。鳴っただけの通話は、入れない
   * （同じ人の、ほかの画面が出た通話を、自分の通話と取り違えて切らないように）。
   */
  const entered = new Set<string>();
  /** 送り主が変わるたびに進める。古い送り主の時に始めた返事を、捨てるのに使う。 */
  let epoch = 0;
  let restoreSeq = 0;
  /** 合図が届くたびに進める。取り直しの返事より新しい合図が届いていたら、その返事は使わない。 */
  let eventSeq = 0;

  let view: CallView = NONE;
  const listeners = new Set<() => void>();

  const computeView = (): CallView => {
    if (me === null) return NONE;
    if (local.phase === "idle") return note === null ? NONE : { screen: "ended", note };
    if (local.phase === "starting") return STARTING;
    const self = selfIn(local.call, me);
    const screen = screenOf(local, me);
    if (self === null || screen === null) return NONE;
    // 画面には、同じ端末・人を 1 行だけ出す（入り直した相手の、前の行は出さない）
    const call = { ...local.call, participants: presentParticipants(local.call) };
    if (screen === "incoming") return { screen, call, self, problem };
    if (screen === "joining" || session === null) {
      return { screen: "joining", call, self, auto };
    }
    return { screen, call, self, session, auto };
  };

  /** 状態を変えたあとに呼ぶ。音と、期限の見張りを合わせ、画面に知らせる。 */
  const publish = () => {
    syncSound();
    syncRingCheck();
    view = computeView();
    for (const listener of listeners) listener();
  };

  /** 呼び出しの途中の通話（呼び出されている・かけて、まだ誰も出ていない）。 */
  const ringingCall = (): Call | null => {
    if (local.phase === "incoming") return local.call;
    return local.phase === "in" && local.call.status === "ringing" ? local.call : null;
  };

  const syncSound = () => {
    const want =
      local.phase === "incoming"
        ? "ring"
        : local.phase === "in" &&
            me !== null &&
            local.call.kind === "call" &&
            local.call.status === "ringing" &&
            selfIn(local.call, me)?.role === "caller"
          ? "ringback"
          : null;
    if (sound?.kind === want) return;
    sound?.stop();
    sound =
      want === null
        ? null
        : { kind: want, stop: want === "ring" ? deps.sounds.ring() : deps.sounds.ringback() };
  };

  /** 呼び出しの期限を過ぎても終わりの合図が来なければ、サーバーに確かめる（合図を取りこぼした時のため）。 */
  const syncRingCheck = () => {
    const call = ringingCall();
    if (call === null) {
      if (ringCheckTimer !== null) deps.clearTimeout(ringCheckTimer);
      ringCheckTimer = null;
      return;
    }
    if (ringCheckTimer !== null) return;
    const wait = Math.min(
      Math.max(Date.parse(call.ringUntil) - deps.now(), 0) + RING_CHECK_GRACE_MS,
      RING_CHECK_MAX_MS,
    );
    armRingCheck(wait);
  };

  const armRingCheck = (wait: number) => {
    ringCheckTimer = deps.setTimeout(() => {
      ringCheckTimer = null;
      if (ringingCall() === null) return;
      // 端末の時計が進んでいると早く来るので、まだ鳴っていたら、また確かめる
      armRingCheck(RING_CHECK_AGAIN_MS);
      void restore();
    }, wait);
  };

  const clearNote = () => {
    if (noteTimer !== null) deps.clearTimeout(noteTimer);
    noteTimer = null;
    note = null;
  };

  const showNote = (next: EndNote) => {
    clearNote();
    note = next;
    noteTimer = deps.setTimeout(() => {
      noteTimer = null;
      note = null;
      publish();
    }, NOTE_MS);
  };

  /** 覚えておく数を超えたら、古い物から忘れる。 */
  const remember = (set: Set<string>, callId: string) => {
    set.add(callId);
    if (set.size > CLOSED_KEPT) {
      const oldest = set.values().next().value;
      if (oldest !== undefined) set.delete(oldest);
    }
  };

  const close = (callId: string) => remember(closed, callId);

  const dropSession = () => {
    if (roomClosedTimer !== null) deps.clearTimeout(roomClosedTimer);
    roomClosedTimer = null;
    unwatchSession?.();
    unwatchSession = null;
    session?.close();
    session = null;
  };

  /** 出している通話を片付ける。 */
  const finish = (call: Call, endNote: EndNote | null) => {
    close(call.id);
    deps.tabs.forget(call.id);
    dropSession();
    local = { phase: "idle" };
    auto = false;
    problem = null;
    if (endNote !== null) showNote(endNote);
    publish();
    if (endNote !== null) deps.sounds.chime("end");
  };

  /** 映像と音声をつなぎ、通話の画面に入る。 */
  const enter = (call: Call, media: CallMedia, autoJoined: boolean) => {
    const self = me === null ? null : selfIn(call, me);
    if (self === null) return;
    if (call.status === "ended") {
      finish(call, endNoteOf(call, self));
      return;
    }
    deps.tabs.record(call.id);
    remember(entered, call.id);
    clearNote();
    local = { phase: "in", call };
    auto = autoJoined;
    problem = null;
    const opened = deps.openMedia(media);
    session = opened;
    unwatchSession = opened.subscribe(() => {
      if (session !== opened || local.phase !== "in") return;
      const { link } = opened.getSnapshot();
      if (link === "closed") {
        // サーバーが部屋を閉じた = 通話が終わった。終わった理由は、合図（call）で届く。
        // 部屋が閉じた方が先に届くこともあるので、「接続が切れた」とは言わずに、合図を少し待つ
        roomClosedTimer ??= deps.setTimeout(() => {
          roomClosedTimer = null;
          void confirmRoomClosed(opened);
        }, ROOM_CLOSED_GRACE_MS);
        return;
      }
      // つなぎ直せなかった時は、こちらから切る
      if (link !== "lost") return;
      const lostCall = local.call;
      finish(lostCall, NOTE.lost);
      void deps.api.leave(lostCall.id).catch(noop);
    });
    publish();
  };

  /** 呼び出しを出す。自動で出る端末（放送・自動応答）は、人を待たずに出る。 */
  const ring = (call: Call) => {
    if (me === null) return;
    const self = selfIn(call, me);
    if (self === null) return;
    clearNote();
    local = { phase: "incoming", call };
    problem = null;
    if (self.autoJoin) {
      void answerNow(true);
      return;
    }
    publish();
  };

  const answerNow = async (autoJoined: boolean) => {
    if (local.phase !== "incoming") return;
    const call = local.call;
    const at = epoch;
    remember(entered, call.id);
    local = { phase: "joining", call };
    auto = autoJoined;
    problem = null;
    // ひとりでに入る時は、部屋にいる人に分かるように、音で知らせる
    if (autoJoined) deps.sounds.chime(call.kind === "broadcast" ? "broadcast" : "auto-answer");
    publish();

    const mine = () => at === epoch && local.phase === "joining" && local.call.id === call.id;
    let reply: { call: Call; media: CallMedia };
    try {
      reply = await deps.api.answer(call.id);
    } catch (error) {
      if (!mine() || local.phase !== "joining") return;
      if (isApiError(error, "network") && !autoJoined) {
        // 届かなかっただけなら、もう一度「出る」を押せるように戻す
        local = { phase: "incoming", call: local.call };
        problem = "network";
        publish();
        return;
      }
      finish(local.call, isApiError(error, "network") ? NOTE.failed : NOTE.alreadyOver);
      return;
    }
    if (!mine() || local.phase !== "joining") {
      // 待っている間に、片付けた（終わった・送り主が変わった）。入ったままにしない
      if (reply.call.status !== "ended") void deps.api.leave(call.id).catch(noop);
      return;
    }
    enter(latestOf(reply.call, local.call), reply.media, autoJoined);
  };

  const apply = (decision: Decision) => {
    switch (decision.do) {
      case "ignore":
      case "orphan":
        return;
      case "keep": {
        const held = kept.get(decision.call.id);
        kept.set(decision.call.id, held ? latestOf(held, decision.call) : decision.call);
        return;
      }
      case "ring":
        ring(decision.call);
        return;
      case "update":
        if (local.phase === "incoming" || local.phase === "joining" || local.phase === "in") {
          const newcomer = local.phase === "in" && hasNewcomer(local.call, decision.call);
          local = { ...local, call: decision.call };
          publish();
          // 途中から誰かが入った時は、通話の中の人に分かるように、音で知らせる（黙って入ることは、できない）
          if (newcomer) deps.sounds.chime("auto-answer");
        }
        return;
      case "finish":
        finish(decision.call, decision.note);
        return;
    }
  };

  /** 待っていた返事（かけた・途中から入った）が届いた。通話の画面に入る。 */
  const enterReply = (reply: { call: Call; media: CallMedia }) => {
    // 返事より先に、合図で新しい様子が届いていることがある
    const ahead = kept.get(reply.call.id);
    kept.clear();
    enter(ahead ? latestOf(reply.call, ahead) : reply.call, reply.media, false);
  };

  /** この画面が、その通話を持っているか（ほかのタブに聞かれた時の答え）。 */
  const holds = (callId: string): boolean =>
    // かけている途中は、通話の id がまだ分からないので、自分のものかもしれない
    local.phase === "starting" ||
    ((local.phase === "in" || local.phase === "joining") && local.call.id === callId);

  const restore = async () => {
    if (me === null) return;
    const at = epoch;
    const seq = ++restoreSeq;
    const eventsBefore = eventSeq;
    let current: Call | null;
    try {
      current = await deps.api.current();
    } catch {
      return;
    }
    if (at !== epoch || seq !== restoreSeq || me === null) return;
    if (eventsBefore !== eventSeq) {
      // 待っている間に合図が届いた。返事は、その合図より古いかもしれないので、取り直す
      await restore();
      return;
    }
    const decision = decideOnRestore(local, current, me, closed);
    if (decision.do !== "orphan") {
      apply(decision);
      return;
    }
    // 入ったままの通話を、この画面はつないでいない。
    // 利用者は、ほかのブラウザ（スマホ・パソコン）でも同じ人なので、この画面が入った通話（読み込み直す前の
    // 自分も含む）だけを切る。鳴っただけで、ほかの画面が出た通話には、触らない。
    // 端末は 1 台だけなので、ほかのタブが持っていなければ、切る
    const callId = decision.callId;
    const ownedHere = me.kind === "device" || deps.tabs.isMine(callId) || entered.has(callId);
    if (!ownedHere) return;
    if (await deps.tabs.heldElsewhere(callId)) return;
    if (at !== epoch || holds(callId)) return;
    deps.tabs.forget(callId);
    void deps.api.leave(callId).catch(noop);
  };

  /** 部屋が閉じたのに、終わりの合図が来ない。サーバーに確かめて、片付ける。 */
  const confirmRoomClosed = async (opened: MediaSession) => {
    await restore();
    // サーバーは「まだ続いている」と言うが、部屋には戻れない。つなぎ直せなかった時と同じに片付ける
    if (session !== opened || local.phase !== "in") return;
    const call = local.call;
    finish(call, NOTE.lost);
    void deps.api.leave(call.id).catch(noop);
  };

  /** 通話の途中なら、この画面の側を片付けて、その通話の id を返す。 */
  const abandon = (): string | null => {
    if (local.phase !== "in" && local.phase !== "joining") return null;
    const callId = local.call.id;
    close(callId);
    deps.tabs.forget(callId);
    dropSession();
    local = { phase: "idle" };
    auto = false;
    return callId;
  };

  return {
    getView: () => view,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    setMe: (next) => {
      if (me?.kind === next?.kind && me?.id === next?.id) return;
      // ログアウトした・端末が削除された。通話の途中なら、切る
      const callId = abandon();
      if (callId !== null) deps.api.leaveOnExit(callId);
      epoch++;
      me = next;
      local = { phase: "idle" };
      kept.clear();
      entered.clear();
      problem = null;
      clearNote();
      publish();
    },

    start: async (request) => {
      if (me === null || local.phase !== "idle") throw new ApiError("already_in_call", 409);
      const at = epoch;
      clearNote();
      kept.clear();
      local = { phase: "starting" };
      publish();
      let reply: { call: Call; media: CallMedia };
      try {
        reply = await deps.api.start(request);
      } catch (error) {
        if (at === epoch && local.phase === "starting") {
          local = { phase: "idle" };
          publish();
        }
        throw error;
      }
      if (at !== epoch || local.phase !== "starting") {
        // 待っている間に、送り主が変わった。かけた通話は、やめる
        void deps.api.leave(reply.call.id).catch(noop);
        return;
      }
      enterReply(reply);
    },

    join: async (callId) => {
      if (me === null || local.phase !== "idle") throw new ApiError("already_in_call", 409);
      const at = epoch;
      clearNote();
      kept.clear();
      // 前に、この画面が切った・断った通話でも、入り直せる（その合図を、また見る）
      const wasClosed = closed.delete(callId);
      local = { phase: "starting" };
      publish();
      let reply: { call: Call; media: CallMedia };
      try {
        reply = await deps.api.join(callId);
      } catch (error) {
        if (wasClosed) close(callId);
        if (at === epoch && local.phase === "starting") {
          local = { phase: "idle" };
          publish();
        }
        throw error;
      }
      if (at !== epoch || local.phase !== "starting") {
        // 待っている間に、送り主が変わった。入った通話からは、出る
        void deps.api.leave(callId).catch(noop);
        return;
      }
      enterReply(reply);
    },

    answer: () => void answerNow(false),

    decline: () => {
      if (local.phase !== "incoming") return;
      const callId = local.call.id;
      close(callId);
      local = { phase: "idle" };
      problem = null;
      publish();
      void deps.api.decline(callId).catch(noop);
    },

    hangUp: () => {
      const callId = abandon();
      if (callId === null) return;
      publish();
      void deps.api.leave(callId).catch(noop);
    },

    dismissNote: () => {
      if (note === null) return;
      clearNote();
      publish();
    },

    onCallEvent: (call) => {
      if (me === null) return;
      eventSeq++;
      apply(decideOnEvent(local, call, me, closed));
      // 終わった通話は、遅れて届いた古い返事で、もう一度鳴らさない
      if (call.status === "ended") close(call.id);
    },

    restore,

    onPageHide: () => {
      const callId = abandon();
      if (callId === null) return;
      deps.api.leaveOnExit(callId);
      publish();
    },

    attach: () => deps.tabs.serve(holds),
  };
}

/** 前の写しにいなかった参加者が、入っているか（途中から、誰かが入った）。 */
function hasNewcomer(before: Call, after: Call): boolean {
  if (before.status !== "active") return false;
  const known = new Set(before.participants.map((p) => p.id));
  return after.participants.some((p) => !known.has(p.id) && p.state === "joined");
}

function noop(): void {}
