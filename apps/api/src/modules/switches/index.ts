// switches モジュールの出口。外からは、ここが出しているものだけを使う。
// 部屋に置いた照明とスイッチ（Home Assistant にある light.*・switch.* のエンティティ）と、点ける・消すの取り次ぎ。持つテーブルは switches。

export type { SourceSwitch, SwitchPorts } from "./ports";
export { createSwitches, type SwitchesOptions } from "./routes";
