// モジュールの間で「起きたこと」を知らせる道。モジュールどうしは import しないので、
// 知らせる側はここに emit し、聞く側はここで on する（つなぐのは app.ts か、聞く側のモジュール）。
// 同じプロセスの中だけに届く。ほかのレプリカへ伝えるのは、聞いた側（realtime）の仕事。

export type DomainEvents = {
  /** 部屋が増えた・名前が変わった・消えた。 */
  "rooms.changed": Record<string, never>;
  /** 端末が増えた・名前や部屋が変わった・消えた。 */
  "devices.changed": Record<string, never>;
  /** 管理者が、家の音を入れた・入れ替えた・初めの音に戻した。 */
  "sounds.changed": Record<string, never>;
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
