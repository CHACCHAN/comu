// 試験の準備（setup.ts）が起こした、作り物の Home Assistant。api の全体（app.ts）は、ここへつないでいる。
// 全体の試験（src/*acceptance.test.ts）が、HA の側（カメラ・カメラの 1 枚）を動かす時に使う。
import type { FakeHomeAssistant } from "@comu/fake-home-assistant";

let current: FakeHomeAssistant | null = null;

export function setTestHomeAssistant(homeAssistant: FakeHomeAssistant): void {
  current = homeAssistant;
}

/** 試験の準備が起こした、作り物の HA。変えた物（カメラなど）は、試験の終わりに戻す。 */
export function testHomeAssistant(): FakeHomeAssistant {
  if (current === null) throw new Error("試験の準備（test/setup.ts）が、まだ走っていない");
  return current;
}
