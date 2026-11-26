import { expect, test } from "bun:test";
import type { CallParticipantState } from "@comu/shared";
import { judge, type RuleParticipant } from "./rules";

/** 先頭がかけた側、残りが受ける側。 */
function people(
  caller: CallParticipantState,
  ...callees: CallParticipantState[]
): RuleParticipant[] {
  return [
    { role: "caller", state: caller },
    ...callees.map((state): RuleParticipant => ({ role: "callee", state })),
  ];
}

const ringing = { kind: "call", status: "ringing" } as const;
const active = { kind: "call", status: "active" } as const;
const broadcast = { kind: "broadcast", status: "active" } as const;

test("呼び出している間: 誰かが出れば始まり、かけた側がやめれば cancelled", () => {
  expect(judge(ringing, people("joined", "ringing", "ringing"), false)).toBeNull();
  expect(judge(ringing, people("joined", "joined", "ringing"), false)).toEqual({
    status: "active",
  });
  expect(judge(ringing, people("left", "ringing"), false)).toEqual({
    status: "ended",
    reason: "cancelled",
  });
});

test("呼び出している間: 全員が断れば declined。1 台でも呼び出し中なら待つ", () => {
  expect(judge(ringing, people("joined", "declined", "ringing"), false)).toBeNull();
  expect(judge(ringing, people("joined", "declined", "declined"), false)).toEqual({
    status: "ended",
    reason: "declined",
  });
});

test("呼び出している間: 期限が過ぎて誰も残らなければ no_answer（断った端末が混ざっていても）", () => {
  expect(judge(ringing, people("joined", "missed", "missed"), true)).toEqual({
    status: "ended",
    reason: "no_answer",
  });
  expect(judge(ringing, people("joined", "declined", "missed"), true)).toEqual({
    status: "ended",
    reason: "no_answer",
  });
});

test("始まった後: 入っているのが 1 台以下で、呼び出し中もいなければ hung_up", () => {
  expect(judge(active, people("joined", "joined"), false)).toBeNull();
  expect(judge(active, people("joined", "left"), false)).toEqual({
    status: "ended",
    reason: "hung_up",
  });
  expect(judge(active, people("left", "joined"), false)).toEqual({
    status: "ended",
    reason: "hung_up",
  });
  // まだ呼び出している相手がいる間は、1 台でも待つ
  expect(judge(active, people("joined", "left", "ringing"), false)).toBeNull();
  expect(judge(active, people("joined", "left", "missed"), true)).toEqual({
    status: "ended",
    reason: "hung_up",
  });
});

test("始まった後: 通話は、かけた側が出ても 2 台残れば続く。放送は、かけた側が出たら終わる", () => {
  expect(judge(active, people("left", "joined", "joined"), false)).toBeNull();
  expect(judge(broadcast, people("left", "joined", "joined"), false)).toEqual({
    status: "ended",
    reason: "hung_up",
  });
  expect(judge(broadcast, people("joined", "joined", "left"), false)).toBeNull();
  expect(judge(broadcast, people("joined", "left", "left"), false)).toEqual({
    status: "ended",
    reason: "hung_up",
  });
});
