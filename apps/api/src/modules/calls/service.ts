// 通話の中身（かける・出る・出ない・切る・期限・LiveKit との突き合わせ）。
//
//   通話を変える時は、必ず `change` を通す。1 つのトランザクションの中で
//     calls の行に鍵をかける（SELECT … FOR UPDATE）→ いまの状態を読む → 変える → 決まり（rules.ts）で
//     通話の行き先を決める → 書く → 参加者の全員に合図を送る → commit
//   の順に行う。鍵を持ったまま読んで決めるので、同時に来た変更は 1 つずつ順になり、同じ変更が 2 度かかることは無い。
//   合図も鍵の中で送るので、api が何台あっても、変わった順に届く。
//   LiveKit の部屋を消すのは、commit の後（外への呼び出しを、鍵を持ったまま待たない）。
//
//   「かける」だけは、別々の通話の間で端末を取り合うので、通話の行ではなく、DB の勧告ロックで 1 つずつにする。
import type {
  Call,
  CallMedia,
  CallParticipantState,
  Principal,
  StartCallRequest,
} from "@comu/shared";
import type { Prisma } from "../../generated/prisma/client";
import { db } from "../../platform/db";
import { env } from "../../platform/env";
import type { LiveKit } from "./livekit";
import type { CallPorts, DirectoryDevice } from "./ports";
import { judge, type Verdict } from "./rules";

type CallRow = Prisma.CallGetPayload<{ include: { participants: true } }>;
type ParticipantRow = CallRow["participants"][number];

/** 送り主を、参加者の行と比べる形にしたもの。 */
type Who = { deviceId: string } | { userId: string };

export type CallTimings = {
  /** 呼び出す長さ。 */
  ringMs: number;
  /** 「入った」ことにしてから、LiveKit の部屋に現れるまで待つ長さ。これを過ぎても部屋にいなければ、出たものとして扱う。 */
  joinGraceMs: number;
  /** 終わった通話の部屋が LiveKit に残っていないかを、終わってからこの長さだけ見る。 */
  endedSweepMs: number;
};

export type StartError =
  | "target_not_found"
  | "already_in_call"
  | "nobody_reachable"
  | "media_unavailable";
export type AnswerError = "call_not_found" | "call_ended" | "not_ringing";
export type LeaveError = "call_not_found";

type Result<Value, Code> = ({ ok: true } & Value) | { ok: false; error: Code };

/** `change` の中で、通話を変えるための口。 */
type Draft = {
  readonly call: Readonly<CallRow>;
  /** この変更の時刻。 */
  readonly at: Date;
  set(participant: ParticipantRow, state: CallParticipantState): void;
  /** 呼び出しの期限が過ぎたための変更だと伝える（「出なかった」として終わる）。 */
  ringTimedOut(): void;
  /** api か LiveKit の失敗として、通話を終える。 */
  fail(): void;
  /** commit の後で、LiveKit の部屋から出す（通話が続く時だけ。終わる時は、部屋ごと消える）。 */
  kick(participant: ParticipantRow): void;
};

const UNFINISHED = { not: "ended" } as const;
const IN_CALL: CallParticipantState[] = ["ringing", "joined"];

/** 「かける」を 1 つずつにする勧告ロックの名前。 */
const START_LOCK = "comu:calls:start";

// 鍵を待つ時間も入るので、Prisma の既定（5 秒）より長くする
const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 } as const;

export type CallService = ReturnType<typeof createCallService>;

export function createCallService(ports: CallPorts, media: LiveKit, timings: CallTimings) {
  // --- 通話を変える ---

  /**
   * 通話を 1 つ変える。`decide` は、鍵を持って読んだいまの状態を見て変える（断る時は、理由を返す）。
   * 通話が無ければ null。変わった時だけ、参加者の全員に合図を 1 度送る。
   * `announce` は、作ったばかりの通話を初めて知らせる時（変わっていなくても送る）。
   */
  async function change<Code extends string = never>(
    callId: string,
    decide: (draft: Draft) => Code | null,
    options: { announce?: boolean } = {},
  ): Promise<{ call: Call; error: Code | null } | null> {
    const outcome = await db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM calls WHERE id = ${callId}::uuid FOR UPDATE`;
      if (locked.length === 0) return null;
      const row = await tx.call.findUniqueOrThrow({
        where: { id: callId },
        include: { participants: true },
      });

      const at = new Date();
      const before = new Map(row.participants.map((p) => [p.id, p.state]));
      const flags = { ringTimedOut: false, failed: false };
      const kicked: string[] = [];
      const error = decide({
        call: row,
        at,
        set(participant, state) {
          participant.state = state;
          if (state === "joined") participant.joinedAt = at;
          if (state === "left") participant.leftAt = at;
        },
        ringTimedOut() {
          flags.ringTimedOut = true;
        },
        fail() {
          flags.failed = true;
        },
        kick(participant) {
          kicked.push(participant.id);
        },
      });
      if (error !== null) return { call: toCall(row), error, ended: false, kicked: [] };

      const wasEnded = row.status === "ended";
      if (!wasEnded) settle(row, at, flags);
      const dirty = row.participants.filter((p) => p.state !== before.get(p.id));
      const changed = dirty.length > 0 || (!wasEnded && row.status === "ended");
      if (changed) {
        for (const state of new Set(dirty.map((p) => p.state))) {
          await tx.callParticipant.updateMany({
            where: { id: { in: dirty.filter((p) => p.state === state).map((p) => p.id) } },
            data: {
              state,
              ...(state === "joined" ? { joinedAt: at } : {}),
              ...(state === "left" ? { leftAt: at } : {}),
            },
          });
        }
        // 参加者だけが変わった時も、通話の updatedAt を進める
        await tx.call.update({
          where: { id: callId },
          data: {
            status: row.status,
            endReason: row.endReason,
            answeredAt: row.answeredAt,
            endedAt: row.endedAt,
          },
        });
      }
      const call = toCall(row);
      // 作ってから知らせるまでの間に、ほかの変更が先に知らせていたら、重ねて知らせない
      if (changed || (options.announce && isUntouched(row))) await notify(call);
      return {
        call,
        error: null,
        // 知らせる前から終わっていた通話（かけた直後に終わった、など）も、部屋を消し直す
        ended: row.status === "ended" && (changed || options.announce === true),
        kicked,
      };
    }, TX_OPTIONS);
    if (outcome === null) return null;

    if (outcome.ended) {
      await cleanUp("部屋を消せない", () => media.deleteRoom(callId));
    } else {
      for (const participantId of outcome.kicked) {
        await cleanUp("部屋から出せない", () => media.removeParticipant(callId, participantId));
      }
    }
    return { call: outcome.call, error: outcome.error };
  }

  /** 参加者が変わった後の、通話の行き先を決めて `row` に書く。 */
  function settle(row: CallRow, at: Date, flags: { ringTimedOut: boolean; failed: boolean }): void {
    if (row.status === "ended") return;
    const failed: Verdict = { status: "ended", reason: "failed" };
    const { kind, participants } = row;
    let verdict = flags.failed
      ? failed
      : judge({ kind, status: row.status }, participants, flags.ringTimedOut);
    if (verdict?.status === "active") {
      row.status = "active";
      row.answeredAt = at;
      // 始まった通話として、もう 1 度見る（出たのと同時に、かけた側がいなくなっていた時）
      verdict = judge({ kind, status: "active" }, participants, flags.ringTimedOut);
    }
    if (verdict?.status !== "ended") return;
    row.status = "ended";
    row.endReason = verdict.reason;
    row.endedAt = at;
    for (const participant of participants) {
      if (participant.state === "joined") {
        participant.state = "left";
        participant.leftAt = at;
      } else if (participant.state === "ringing") {
        participant.state = "missed";
      }
    }
  }

  /** 通話の参加者の全員へ（もう出た・断った相手にも。画面を片付けられるように）。 */
  async function notify(call: Call): Promise<void> {
    const deviceIds = new Set<string>();
    const userIds = new Set<string>();
    for (const participant of call.participants) {
      if (participant.deviceId !== null) deviceIds.add(participant.deviceId);
      if (participant.userId !== null) userIds.add(participant.userId);
    }
    try {
      await ports.notify(
        { deviceIds: [...deviceIds], userIds: [...userIds] },
        { type: "call", call },
      );
    } catch (error) {
      // 合図が届かなくても、変更は取り消さない（画面は、つなぎ直した時に `GET /current` で取り戻す）
      console.error("calls: 合図を送れない", error);
    }
  }

  /** LiveKit の片付け。失敗しても通話の状態は変えない（残った部屋は、裏の仕事が後で消す）。 */
  async function cleanUp(what: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      console.error(`calls: LiveKit の${what}`, error);
    }
  }

  async function mediaFor(
    call: Call,
    participant: { id: string; name: string; role: "caller" | "callee" },
  ): Promise<CallMedia> {
    // 放送で送れるのは、かけた側だけ
    const canPublish = call.kind === "call" || participant.role === "caller";
    const token = await media.token({
      callId: call.id,
      participantId: participant.id,
      name: participant.name,
      canPublish,
    });
    return { url: env.LIVEKIT_PUBLIC_URL, token, canPublish };
  }

  // --- かける ---

  async function start(
    principal: Principal,
    request: StartCallRequest,
  ): Promise<Result<{ call: Call; media: CallMedia }, StartError>> {
    const who = whoOf(principal);
    const [devices, onlineIds] = await Promise.all([ports.listDevices(), ports.onlineDeviceIds()]);
    const targets = resolveTarget(request.target, devices);
    if (targets === null) return { ok: false, error: "target_not_found" };

    const online = new Set(onlineIds);
    const ownDeviceId = principal.kind === "device" ? principal.deviceId : null;
    const candidates = targets.filter((d) => d.id !== ownDeviceId && online.has(d.id));
    const autoJoinAll = request.kind === "broadcast";

    const created = await db.$transaction(async (tx) => {
      // 同時に来た「かける」が、同じ端末を 2 つの通話に入れないように、1 つずつ見る
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${START_LOCK}))`;
      const busy = await tx.callParticipant.findMany({
        where: {
          state: { in: IN_CALL },
          call: { status: UNFINISHED },
          OR: [who, { deviceId: { in: candidates.map((d) => d.id) } }],
        },
        select: { deviceId: true, userId: true },
      });
      const callerBusy = busy.some((p) =>
        "deviceId" in who ? p.deviceId === who.deviceId : p.userId === who.userId,
      );
      if (callerBusy) return "already_in_call" as const;
      const busyDeviceIds = new Set(busy.map((p) => p.deviceId));
      const callees = candidates.filter((d) => !busyDeviceIds.has(d.id));
      if (callees.length === 0) return "nobody_reachable" as const;

      const now = new Date();
      const ownDevice = devices.find((d) => d.id === ownDeviceId);
      return await tx.call.create({
        data: {
          kind: request.kind,
          status: "ringing",
          createdAt: now,
          ringUntil: new Date(now.getTime() + timings.ringMs),
          participants: {
            create: [
              {
                role: "caller",
                deviceId: principal.kind === "device" ? principal.deviceId : null,
                userId: principal.kind === "user" ? principal.userId : null,
                name: principal.name,
                roomId: principal.kind === "device" ? principal.roomId : null,
                roomName: ownDevice?.roomName ?? null,
                state: "joined",
                joinedAt: now,
              },
              ...callees.map((device) => ({
                role: "callee" as const,
                deviceId: device.id,
                name: device.name,
                roomId: device.roomId,
                roomName: device.roomName,
                state: "ringing" as const,
                autoJoin: autoJoinAll || device.autoAnswer,
              })),
            ],
          },
        },
        include: { participants: true },
      });
    }, TX_OPTIONS);
    if (typeof created === "string") return { ok: false, error: created };

    // 部屋は、呼び出す前に作っておく（LiveKit が動いていないのに、端末を鳴らさない）
    let callMedia: CallMedia;
    try {
      const caller = created.participants.find((p) => p.role === "caller");
      if (!caller) throw new Error("かけた側の行が無い");
      await media.createRoom(
        created.id,
        Math.ceil(timings.ringMs / 1000) + EMPTY_ROOM_MARGIN_SECONDS,
      );
      callMedia = await mediaFor(toCall(created), caller);
    } catch (error) {
      console.error("calls: LiveKit の部屋を用意できない", error);
      await change(created.id, (draft) => {
        if (draft.call.status !== "ended") draft.fail();
        return null;
      });
      return { ok: false, error: "media_unavailable" };
    }

    // ここで初めて、受ける側に呼び出しが届く
    const announced = await change(created.id, () => null, { announce: true });
    if (announced === null) throw new Error("作ったばかりの通話が無い");
    return { ok: true, call: announced.call, media: callMedia };
  }

  // --- 出る・出ない・切る ---

  async function answer(
    callId: string,
    principal: Principal,
  ): Promise<Result<{ call: Call; media: CallMedia }, AnswerError>> {
    const who = whoOf(principal);
    const changed = await change<AnswerError>(callId, (draft) => {
      const me = mine(draft.call, who);
      if (!me) return "call_not_found";
      if (draft.call.status === "ended") return "call_ended";
      if (me.state !== "ringing") return "not_ringing";
      draft.set(me, "joined");
      return null;
    });
    if (changed === null) return { ok: false, error: "call_not_found" };
    if (changed.error !== null) return { ok: false, error: changed.error };
    const me = mine(changed.call, who);
    if (!me) throw new Error("出た参加者の行が無い");
    return { ok: true, call: changed.call, media: await mediaFor(changed.call, me) };
  }

  async function decline(
    callId: string,
    principal: Principal,
  ): Promise<Result<{ call: Call }, AnswerError>> {
    const who = whoOf(principal);
    const changed = await change<AnswerError>(callId, (draft) => {
      const me = mine(draft.call, who);
      if (!me) return "call_not_found";
      if (draft.call.status === "ended") return "call_ended";
      if (me.state !== "ringing") return "not_ringing";
      draft.set(me, "declined");
      return null;
    });
    if (changed === null) return { ok: false, error: "call_not_found" };
    if (changed.error !== null) return { ok: false, error: changed.error };
    return { ok: true, call: changed.call };
  }

  /** 切る・やめる。もう出ていても、通話が終わっていても、そのまま通話を返す（何度呼んでもよい）。 */
  async function leave(
    callId: string,
    principal: Principal,
  ): Promise<Result<{ call: Call }, LeaveError>> {
    const who = whoOf(principal);
    const changed = await change<LeaveError>(callId, (draft) => {
      const me = mine(draft.call, who);
      if (!me) return "call_not_found";
      if (draft.call.status !== "ended") depart(draft, me);
      return null;
    });
    if (changed === null || changed.error !== null) return { ok: false, error: "call_not_found" };
    return { ok: true, call: changed.call };
  }

  /** 呼び出されている途中なら「出ない」、入っているなら「出た」にする。 */
  function depart(draft: Draft, participant: ParticipantRow): void {
    if (participant.state === "ringing") {
      draft.set(participant, "declined");
    } else if (participant.state === "joined") {
      draft.set(participant, "left");
      draft.kick(participant);
    }
  }

  /** 自分が呼び出されているか、入っている通話。 */
  async function current(principal: Principal): Promise<Call | null> {
    const row = await db.call.findFirst({
      where: {
        status: UNFINISHED,
        participants: { some: { ...whoOf(principal), state: { in: IN_CALL } } },
      },
      include: { participants: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return row ? toCall(row) : null;
  }

  // --- 人の操作でない変更 ---

  /** 端末が消された。その端末は、終わっていない通話から出た（出なかった）ものとして扱う。 */
  async function deviceDeleted(deviceId: string): Promise<void> {
    const rows = await db.callParticipant.findMany({
      where: { deviceId, state: { in: IN_CALL }, call: { status: UNFINISHED } },
      select: { callId: true },
    });
    for (const { callId } of rows) {
      await change(callId, (draft) => {
        if (draft.call.status === "ended") return null;
        for (const participant of draft.call.participants) {
          if (participant.deviceId === deviceId) depart(draft, participant);
        }
        return null;
      });
    }
  }

  /**
   * LiveKit が「部屋から出た」と知らせてきた。知らない部屋・参加者なら、何もしない。
   * つなぎ直した後に遅れて届いた知らせで切らないように、いま部屋にいないことを LiveKit に確かめてから変える。
   */
  async function participantGone(callId: string, participantId: string): Promise<void> {
    if (!isUuid(callId) || !isUuid(participantId)) return;
    const known = await db.callParticipant.findFirst({
      where: { id: participantId, callId, state: "joined", call: { status: UNFINISHED } },
      select: { id: true },
    });
    if (!known) return;
    try {
      if ((await media.presentParticipantIds(callId)).has(participantId)) return;
    } catch (error) {
      // 確かめられない時は、知らせを信じる
      console.error("calls: LiveKit の部屋を見られない", error);
    }
    await change(callId, (draft) => {
      if (draft.call.status === "ended") return null;
      const participant = draft.call.participants.find((p) => p.id === participantId);
      if (participant?.state === "joined") draft.set(participant, "left");
      return null;
    });
  }

  /**
   * 呼び出しの期限が過ぎた通話を進める。まだ呼び出されている相手は「出なかった」になり、
   * 誰も出ていなければ通話が終わる。api が何台あっても、1 つの通話につき 1 度だけ変わる。
   */
  async function expireRings(): Promise<void> {
    const due = await db.call.findMany({
      where: {
        status: UNFINISHED,
        ringUntil: { lte: new Date() },
        participants: { some: { state: "ringing" } },
      },
      select: { id: true },
    });
    for (const { id } of due) {
      await change(id, (draft) => {
        if (draft.call.status === "ended" || draft.call.ringUntil > draft.at) return null;
        const ringing = draft.call.participants.filter((p) => p.state === "ringing");
        if (ringing.length === 0) return null;
        for (const participant of ringing) draft.set(participant, "missed");
        draft.ringTimedOut();
        return null;
      });
    }
  }

  /**
   * 記録と LiveKit を突き合わせる（webhook が届かなかった時のため）。
   * - 始まった通話で、「入った」ことになってから `joinGraceMs` が過ぎたのに部屋にいない参加者は、出たものとして扱う。
   *   待つ長さは、通話が始まった時と、その参加者が入った時の、遅い方から数える
   *   （かけた側の画面が、相手が出てから LiveKit につなぐ作りでも、切らない）。
   *   まだ誰も出ていない通話は、ここでは見ない（呼び出しの期限で必ず終わる）。
   * - 終わった通話の部屋が残っていたら、消す。
   * LiveKit に聞けない時は、何も変えない（次の回に見る）。
   */
  async function reconcile(): Promise<void> {
    const now = Date.now();
    const cutoff = new Date(now - timings.joinGraceMs);
    const overdue = { state: "joined", joinedAt: { lte: cutoff } } as const;
    const suspects = await db.call.findMany({
      where: { status: "active", answeredAt: { lte: cutoff }, participants: { some: overdue } },
      select: { id: true },
    });
    for (const { id } of suspects) {
      let present: Set<string>;
      try {
        present = await media.presentParticipantIds(id);
      } catch (error) {
        console.error("calls: LiveKit の部屋を見られない。次の回に見る", error);
        continue;
      }
      await change(id, (draft) => {
        if (draft.call.status !== "active") return null;
        for (const participant of draft.call.participants) {
          const gone =
            participant.state === "joined" &&
            participant.joinedAt !== null &&
            participant.joinedAt <= cutoff &&
            !present.has(participant.id);
          if (gone) draft.set(participant, "left");
        }
        return null;
      });
    }

    const ended = await db.call.findMany({
      where: { status: "ended", endedAt: { gte: new Date(now - timings.endedSweepMs) } },
      select: { id: true },
    });
    if (ended.length === 0) return;
    await cleanUp("終わった通話の部屋を消せない", async () => {
      for (const id of await media.existingRooms(ended.map((call) => call.id))) {
        await media.deleteRoom(id);
      }
    });
  }

  return {
    start,
    answer,
    decline,
    leave,
    current,
    deviceDeleted,
    participantGone,
    expireRings,
    reconcile,
  };
}

/** 誰も入らないまま部屋を残す長さは、呼び出す長さに、これだけ足す。 */
const EMPTY_ROOM_MARGIN_SECONDS = 60;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function whoOf(principal: Principal): Who {
  return principal.kind === "device"
    ? { deviceId: principal.deviceId }
    : { userId: principal.userId };
}

function mine<P extends { deviceId: string | null; userId: string | null }>(
  call: { readonly participants: readonly P[] },
  who: Who,
): P | undefined {
  return call.participants.find((p) =>
    "deviceId" in who ? p.deviceId === who.deviceId : p.userId === who.userId,
  );
}

/** 作った時のままか（状態は後戻りしないので、1 度でも変われば、この形には戻らない）。 */
function isUntouched(row: CallRow): boolean {
  return (
    row.status === "ringing" &&
    row.participants.every((p) => p.state === (p.role === "caller" ? "joined" : "ringing"))
  );
}

/** 宛先を端末の一覧に直す。知らない端末・部屋が入っていれば null。 */
function resolveTarget(
  target: StartCallRequest["target"],
  devices: DirectoryDevice[],
): DirectoryDevice[] | null {
  switch (target.type) {
    case "all":
      return devices;
    case "device": {
      const device = devices.find((d) => d.id === target.deviceId);
      return device ? [device] : null;
    }
    case "rooms": {
      // 部屋があるかは、端末の一覧から知る（端末が 1 台も無い部屋は、知らない部屋と同じ扱いになる）
      const roomIds = new Set(target.roomIds);
      const found = devices.filter((d) => roomIds.has(d.roomId));
      const known = new Set(found.map((d) => d.roomId));
      return [...roomIds].every((id) => known.has(id)) ? found : null;
    }
  }
}

/** 返事と合図に出す形。かけた側が先、受ける側は部屋と名前の順。 */
function toCall(row: CallRow): Call {
  const participants = [...row.participants].sort(
    (a, b) =>
      Number(a.role === "callee") - Number(b.role === "callee") ||
      compare(a.roomName ?? "", b.roomName ?? "") ||
      compare(a.name, b.name) ||
      compare(a.id, b.id),
  );
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    endReason: row.endReason,
    participants: participants.map((p) => ({
      id: p.id,
      role: p.role,
      deviceId: p.deviceId,
      userId: p.userId,
      name: p.name,
      roomId: p.roomId,
      roomName: p.roomName,
      state: p.state,
      autoJoin: p.autoJoin,
    })),
    createdAt: row.createdAt.toISOString(),
    ringUntil: row.ringUntil.toISOString(),
    answeredAt: row.answeredAt?.toISOString() ?? null,
    endedAt: row.endedAt?.toISOString() ?? null,
  };
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
