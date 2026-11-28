// 通話の試験（*.test.ts）で使う、作り物の通話。画面からは使わない。
import type { Call, CallParticipant } from "@comu/shared";
import type { Me } from "./state";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const ID = {
  call: uuid(1),
  otherCall: uuid(2),
  user: uuid(10),
  kitchen: uuid(21),
  living: uuid(22),
  study: uuid(23),
  kitchenRoom: uuid(31),
  livingRoom: uuid(32),
  studyRoom: uuid(33),
};

export const USER: Me = { kind: "user", id: ID.user };
export const KITCHEN: Me = { kind: "device", id: ID.kitchen };
export const LIVING: Me = { kind: "device", id: ID.living };
export const STUDY: Me = { kind: "device", id: ID.study };

const ROOMS: Record<string, { name: string; roomId: string; roomName: string }> = {
  [ID.kitchen]: { name: "キッチンのタブレット", roomId: ID.kitchenRoom, roomName: "キッチン" },
  [ID.living]: { name: "リビングのタブレット", roomId: ID.livingRoom, roomName: "リビング" },
  [ID.study]: { name: "書斎のタブレット", roomId: ID.studyRoom, roomName: "書斎" },
};

type Who = Me & { state?: CallParticipant["state"]; autoJoin?: boolean };

function participant(who: Who, role: CallParticipant["role"], index: number): CallParticipant {
  const device = who.kind === "device" ? ROOMS[who.id] : undefined;
  return {
    id: uuid(100 + index),
    role,
    deviceId: who.kind === "device" ? who.id : null,
    userId: who.kind === "user" ? who.id : null,
    name: device?.name ?? "田中 みのり",
    roomId: device?.roomId ?? null,
    roomName: device?.roomName ?? null,
    state: who.state ?? (role === "caller" ? "joined" : "ringing"),
    autoJoin: who.autoJoin ?? false,
  };
}

/** 作り物の通話。`callees` の `state` を変えて、進み具合を作る。 */
export function makeCall(options: {
  id?: string;
  kind?: Call["kind"];
  caller: Who;
  callees: Who[];
  status?: Call["status"];
  endReason?: Call["endReason"];
  ringUntil?: string;
}): Call {
  const callees = options.callees.map((who, index) => participant(who, "callee", index + 1));
  const status =
    options.status ?? (callees.some((callee) => callee.state === "joined") ? "active" : "ringing");
  return {
    id: options.id ?? ID.call,
    kind: options.kind ?? "call",
    status,
    endReason: options.endReason ?? null,
    participants: [participant(options.caller, "caller", 0), ...callees],
    createdAt: "2026-11-26T09:00:00.000Z",
    ringUntil: options.ringUntil ?? "2026-11-26T09:00:45.000Z",
    answeredAt: status === "ringing" ? null : "2026-11-26T09:00:05.000Z",
    endedAt: status === "ended" ? "2026-11-26T09:01:00.000Z" : null,
  };
}

export const ended = (call: Call, endReason: NonNullable<Call["endReason"]>): Call => ({
  ...call,
  status: "ended",
  endReason,
  endedAt: "2026-11-26T09:01:00.000Z",
});

/**
 * 通話に、途中から入った（入り直した）参加者の行を足す。行の id は、足した順（`n`）に大きくなる。
 * 前の行は、そのまま残る。
 */
export function withJoiner(
  call: Call,
  who: Me,
  n: number,
  state: CallParticipant["state"] = "joined",
): Call {
  return {
    ...call,
    participants: [...call.participants, { ...participant({ ...who, state }, "callee", 800 + n) }],
  };
}
