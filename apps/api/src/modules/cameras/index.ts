// cameras モジュールの出口。外からは、ここが出しているものだけを使う。
// 部屋に置いたカメラ（Home Assistant にあるカメラのエンティティ）と、映像のつなぎ（WebRTC）の取り次ぎ。持つテーブルは cameras。

export type { CameraPorts, SourceCamera, SourceDevice, SourceSignal } from "./ports";
export { type CamerasOptions, createCameras } from "./routes";
