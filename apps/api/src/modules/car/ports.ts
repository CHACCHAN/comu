// car が、ほかのモジュールに頼むこと。car はほかのモジュールを import しないので、
// 中身は app.ts が渡す（絵の特徴は vision、カメラの一覧は cameras、カメラの 1 枚は homeassistant）。
import type { CarRegion } from "@comu/shared";

/** 部屋に置いたカメラ（cameras モジュールの物）。 */
export type CarCamera = {
  id: string;
  name: string;
  /** Home Assistant のカメラのエンティティ */
  entityId: string;
  /** いま映せるか（api が HA につながっていて、HA がそのカメラを使えると言っている） */
  available: boolean;
};

/**
 * ports が断る時の訳（`code` を持つ Error で断る）。car は、このうち、知っている物だけを見分ける:
 * vision_unavailable＝絵のモデルが無い・動かない、vision_image_unreadable＝絵として読めない、
 * home_assistant_unavailable＝HA につながっていない、camera_not_in_home_assistant＝HA にそのカメラが無い、
 * camera_snapshot_failed＝HA が、そのカメラの 1 枚を出せない。
 */
export const PORT_ERROR_CODES = [
  "vision_unavailable",
  "vision_image_unreadable",
  "home_assistant_unavailable",
  "camera_not_in_home_assistant",
  "camera_snapshot_failed",
] as const;
export type PortErrorCode = (typeof PORT_ERROR_CODES)[number];

export type CarPorts = {
  vision: {
    /** 絵の特徴を取れるか（モデルが入っている） */
    readonly enabled: boolean;
    /** モデルの名前（入っていなければ null）。見本に、どのモデルで取ったかを残す */
    readonly modelName: string | null;
    /** 絵の、その範囲（無ければ全部）の特徴ベクトル（長さ 1）。断る時は `code` を持つ Error */
    embed(image: Uint8Array, region?: CarRegion | null): Promise<Float32Array>;
    /** 絵の、その範囲（無ければ全部）の小さな JPEG（長い辺が 320px まで）。断る時は `code` を持つ Error */
    thumbnail(image: Uint8Array, region?: CarRegion | null): Promise<Uint8Array>;
  };
  cameras: {
    /** 部屋に置いたカメラの全部 */
    list(): Promise<CarCamera[]>;
  };
  homeAssistant: {
    /** カメラの、いまの 1 枚（絵の中身。ふつうは JPEG）。断る時は `code` を持つ Error */
    cameraSnapshot(entityId: string): Promise<Uint8Array>;
  };
};
