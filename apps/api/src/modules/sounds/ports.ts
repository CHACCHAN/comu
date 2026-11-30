// sounds が、ほかのモジュールに頼むこと（サウンドパネルで、タブレットに効果音を鳴らす時）。
// sounds はほかのモジュールを import しないので、中身は app.ts が渡す（部屋と端末は rooms・devices、在席と合図は realtime）。
import type { RealtimeServerMessage } from "@comu/shared";

export type SoundPorts = {
  /** その部屋の端末（タブレット）の id。部屋が無ければ null。 */
  roomDeviceIds(roomId: string): Promise<string[] | null>;
  /** その端末（タブレット）があるか。 */
  deviceExists(deviceId: string): Promise<boolean>;
  /** いまつながっている端末（タブレット）の id。 */
  onlineDeviceIds(): Promise<string[]>;
  /** 選んだ端末の画面へ、合図を送る。つながっていない端末には、届かないだけ。 */
  notify(
    audience: { deviceIds: string[]; userIds: string[] },
    message: RealtimeServerMessage,
  ): Promise<void>;
};
