// calls が、ほかのモジュールに頼むこと。calls はほかのモジュールを import しないので、
// 中身は app.ts が渡す（端末と部屋は devices・rooms、人は auth、在席と合図は realtime）。
import type { RealtimeServerMessage } from "@comu/shared";

/** 宛先を決めるための端末の情報。 */
export type DirectoryDevice = {
  id: string;
  name: string;
  roomId: string;
  roomName: string;
  /** 通話の呼び出しに、人が出るのを待たずに出る端末か。 */
  autoAnswer: boolean;
};

/** 宛先を決めるための、人（ログインしたことのある利用者）の情報。 */
export type DirectoryUser = {
  id: string;
  name: string;
};

export type CallPorts = {
  /** 全部の端末（部屋の名前つき）。 */
  listDevices(): Promise<DirectoryDevice[]>;
  /** いまつながっている端末（タブレット）の id。 */
  onlineDeviceIds(): Promise<string[]>;
  /** 全部の人（利用者）。 */
  listUsers(): Promise<DirectoryUser[]>;
  /** いま画面を開いている人（利用者）の id。 */
  onlineUserIds(): Promise<string[]>;
  /** 選んだ端末と利用者の画面へ、合図を送る。つながっていない相手には、届かないだけ。 */
  notify(
    audience: { deviceIds: string[]; userIds: string[] },
    message: RealtimeServerMessage,
  ): Promise<void>;
};
