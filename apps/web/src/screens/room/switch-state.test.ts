import { expect, test } from "bun:test";
import type { Switch } from "@comu/shared";
import { canTurnOf, switchReasonOf, switchStateOf, switchWordOf } from "./switch-state";

const light: Switch = {
  id: "9b0c1d2e-3f40-4a51-8b62-c7d8e9f0a101",
  name: "リビングの照明",
  roomId: "0b6f5b0e-3c44-4d0a-9c53-0e0e6d2b7a01",
  entityId: "light.living_room",
  kind: "light",
  available: true,
  on: true,
  unavailableReason: null,
  createdAt: new Date(0).toISOString(),
};
const fan: Switch = { ...light, name: "扇風機", entityId: "switch.fan", kind: "switch", on: false };

test("点いている・消えている（スイッチは、入っている・切れている）。どちらも押せる", () => {
  const cases: [Switch, string][] = [
    [light, "点いている"],
    [{ ...light, on: false }, "消えている"],
    [{ ...fan, on: true }, "入っている"],
    [fan, "切れている"],
  ];
  for (const [item, word] of cases) {
    const state = switchStateOf(item, false);
    expect(switchWordOf(item, state)).toBe(word);
    expect(canTurnOf(state)).toBe(true);
    expect(switchReasonOf(state)).toBeUndefined();
  }
});

test("操作できない時は「使えない」と言い、押せない。訳は、HA につながっていないか、機器が応答しないか", () => {
  const offline: Switch = { ...light, available: false, on: false };
  const cases: [Switch, string][] = [
    [{ ...offline, unavailableReason: "home_assistant" }, "Home Assistant につながっていません"],
    [{ ...offline, unavailableReason: "entity" }, "機器が応答しません"],
  ];
  for (const [item, reason] of cases) {
    const state = switchStateOf(item, false);
    expect(switchWordOf(item, state)).toBe("使えない");
    expect(canTurnOf(state)).toBe(false);
    expect(switchReasonOf(state)).toBe(reason);
  }
});

test("サーバーとの合図が切れている間は「分からない」。押せず、訳は言わない（帯が知らせる）", () => {
  const state = switchStateOf(light, true);
  expect(switchWordOf(light, state)).toBe("分からない");
  expect(canTurnOf(state)).toBe(false);
  expect(switchReasonOf(state)).toBeUndefined();
});
