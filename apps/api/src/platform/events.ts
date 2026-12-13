// モジュールの間で「起きたこと」を知らせる道。モジュールどうしは import しないので、
// 知らせる側はここに emit し、聞く側はここで on する（つなぐのは app.ts か、聞く側のモジュール）。
// 同じプロセスの中だけに届く。ほかのレプリカへ伝えるのは、聞いた側（realtime）の仕事。
import type { HomeAlert } from "@comu/shared";

export type DomainEvents = {
  /** 部屋が増えた・名前が変わった・消えた。 */
  "rooms.changed": Record<string, never>;
  /** 端末が増えた・名前や部屋が変わった・消えた。 */
  "devices.changed": Record<string, never>;
  /** 管理者が、家の音を入れた・入れ替えた・初めの音に戻した。 */
  "sounds.changed": Record<string, never>;
  /** 人（利用者）が増えた・名前が変わった。 */
  "users.changed": Record<string, never>;
  /** 家の中で続いている通話が、始まった・変わった（誰かが出た・入った・切った）・終わった。 */
  "calls.changed": Record<string, never>;
  /** ホームの画面（配置・設定・写真）を、管理者が変えた。 */
  "home.changed": Record<string, never>;
  /** カメラが増えた・名前や部屋が変わった・消えた。 */
  "cameras.changed": Record<string, never>;
  /** 照明・スイッチが増えた・名前や部屋が変わった・消えた・点いた・消えた（HA の様子が変わった）。 */
  "switches.changed": Record<string, never>;
  /** 車が家にあるかの様子が変わった・管理者が、見るカメラ・範囲・見本を変えた。 */
  "car.changed": Record<string, never>;
  /** 地震の知らせ（緊急地震速報・地震情報）が届いた。`realtime` が、タブレットにだけ送る。 */
  "home.alert": { alert: HomeAlert };
  /** 端末が消された。その端末のトークンはもう通らない。 */
  "device.deleted": { deviceId: string };
  /** 端末（タブレット）の最後の接続が切れた。 */
  "device.offline": { deviceId: string; at: Date };
};

type Listener<Name extends keyof DomainEvents> = (
  payload: DomainEvents[Name],
) => void | Promise<void>;

const listeners = new Map<keyof DomainEvents, Set<Listener<never>>>();

export const events = {
  /** 聞き始める。返る関数を呼ぶと、聞くのをやめる。 */
  on<Name extends keyof DomainEvents>(name: Name, listener: Listener<Name>): () => void {
    const set = listeners.get(name) ?? new Set();
    listeners.set(name, set);
    set.add(listener as Listener<never>);
    return () => {
      set.delete(listener as Listener<never>);
    };
  },

  /**
   * 知らせる。聞いている側が全部終わるまで待つ。
   * 聞く側の失敗は、知らせた側には返さない（記録だけする）。知らせる側の処理は、もう済んでいるから。
   */
  async emit<Name extends keyof DomainEvents>(
    name: Name,
    payload: DomainEvents[Name],
  ): Promise<void> {
    const set = listeners.get(name);
    if (!set) return;
    await Promise.all(
      [...set].map(async (listener) => {
        try {
          await (listener as Listener<Name>)(payload);
        } catch (error) {
          console.error(`events: ${name} を聞く側が失敗した`, error);
        }
      }),
    );
  },
};
