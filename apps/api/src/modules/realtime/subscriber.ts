// api どうしの知らせ（Redis の pub/sub）を聞く接続。
// 聞いている間の RedisClient は、ほかのコマンドを送れないので、platform/redis とは別に 1 本持つ。
//
// Bun 1.4.5 の RedisClient は、切れた後に自分でつなぎ直しても、SUBSCRIBE をやり直さない
// （つながっているのに、何も届かなくなる）。だから自動のつなぎ直しは使わず、切れたら作り直す。
import { RedisClient } from "bun";

/**
 * 知らせを流すチャンネルの名前。
 * pub/sub は Redis の DB の番号で分かれない。開発（0 番）・試験（1 番〜）・e2e（15 番）は同じ Redis を
 * 使うので、名前に DB の番号を入れて、互いの知らせが聞こえないようにする。
 */
export function channelName(redisUrl: string): string {
  const path = new URL(redisUrl).pathname.replace(/^\//, "");
  const db = path === "" ? 0 : Number(path);
  if (!Number.isInteger(db) || db < 0) throw new Error(`REDIS_URL の DB の番号が読めない: ${path}`);
  return `realtime:db${db}:fanout`;
}

export type Subscriber = {
  /** 聞き始める。つながらなければ失敗する。 */
  start(): Promise<void>;
  stop(): Promise<void>;
};

export function createSubscriber(options: {
  redisUrl: string;
  channel: string;
  /** Redis の `CLIENT LIST` に出る名前（どの api の接続かが分かるように）。 */
  clientName: string;
  retryMs: number;
  onMessage: (message: string) => void;
  /** 切れた後で、聞き直せた。切れていた間の知らせは届いていない。 */
  onResubscribed: () => void;
}): Subscriber {
  let client: RedisClient | null = null;
  let running = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  async function open(): Promise<void> {
    const next = new RedisClient(options.redisUrl, { autoReconnect: false });
    client = next;
    next.onclose = () => {
      if (client !== next) return;
      client = null;
      if (running) retryLater();
    };
    try {
      await next.send("CLIENT", ["SETNAME", options.clientName]);
      await next.subscribe(options.channel, options.onMessage);
    } catch (error) {
      if (client === next) client = null;
      next.close();
      throw error;
    }
  }

  function retryLater(): void {
    if (retryTimer !== null) return;
    retryTimer = setTimeout(async () => {
      retryTimer = null;
      if (!running) return;
      try {
        await open();
      } catch (error) {
        console.error("realtime: Redis の知らせを聞き直せない。もう一度試す", error);
        if (running && client === null) retryLater();
        return;
      }
      if (running) options.onResubscribed();
    }, options.retryMs);
  }

  return {
    async start() {
      if (running) return;
      running = true;
      try {
        await open();
      } catch (error) {
        running = false;
        throw error;
      }
    },

    async stop() {
      running = false;
      if (retryTimer !== null) clearTimeout(retryTimer);
      retryTimer = null;
      const current = client;
      client = null;
      if (!current) return;
      try {
        await current.unsubscribe();
      } catch {
        // もう切れている
      }
      current.close();
    },
  };
}
