// home モジュールの組み立て: ルートと、裏で動く仕事（地震の知らせを受けて、`home.alert` に出す。画面へ送るのは `realtime` で、タブレットにだけ。
// Home Assistant から届くニュースの記事を覚える）。
import { events } from "../../platform/events";
import { redis } from "../../platform/redis";
import { readQuakeSettings } from "./board";
import { createNews } from "./news";
import type { HomePorts } from "./ports";
import { createQuakeFeed, type QuakeSocket, quakeIdOf, toAlert } from "./quake";
import { createHomeRoutes } from "./routes";
import { createWeather } from "./weather";

/** 設定を見直す間隔（ほかのレプリカで変えた設定に、追いつくため）。 */
const RESYNC_MS = 60_000;
/** 同じ知らせを、もう 1 度送らない長さ（秒）。 */
const SEEN_SECONDS = 15 * 60;

export type HomeOptions = HomePorts & {
  /** 地震の知らせを受ける口（P2P地震情報の WebSocket）。 */
  quakeUrl: string;
  /** WebSocket のつなぎ方・いまの時。試験で代える。 */
  connect?: (url: string) => QuakeSocket;
  now?: () => number;
};

export function createHome(options: HomeOptions) {
  let timer: ReturnType<typeof setInterval> | null = null;
  /** 届いた知らせを、順に片付ける（続報が、前の報を追い越さない）。 */
  let handling: Promise<void> = Promise.resolve();

  const news = createNews(options, { now: options.now });

  const feed = createQuakeFeed({
    url: options.quakeUrl,
    connect: options.connect,
    onMessage: (raw) => {
      handling = handling.then(() => handle(raw));
    },
  });

  async function handle(raw: unknown): Promise<void> {
    // 多くは、関わりのない物（各地域のピア数など）。DB を見る前に捨てる
    const id = quakeIdOf(raw);
    if (id === null) return;
    try {
      const alert = toAlert(raw, await readQuakeSettings());
      if (alert === null) return;
      // 同じ物は、2 度届くことがある（つなぎ直した時・ほかのレプリカも受けている時）。先に取った 1 つだけが送る
      const first = await redis.send("SET", [
        `home:quake:${id}`,
        "1",
        "NX",
        "EX",
        String(SEEN_SECONDS),
      ]);
      if (first === null) return;
      await events.emit("home.alert", { alert });
    } catch (error) {
      console.error("home: 地震の知らせを、画面へ送れなかった", error);
    }
  }

  /** 設定に合わせて、地震の知らせの口を、つなぐ・やめる。 */
  async function sync(): Promise<void> {
    try {
      if ((await readQuakeSettings()).scope === "off") feed.close();
      else feed.open();
    } catch (error) {
      console.error("home: 地震の知らせの設定を読めない。次の回にやり直す", error);
    }
  }

  return {
    routes: createHomeRoutes({
      weather: createWeather(options, { now: options.now }),
      news,
      onSettingsChanged: sync,
    }),

    /** 裏の仕事を始める。何度呼んでもよい。 */
    async start(): Promise<void> {
      if (timer !== null) return;
      timer = setInterval(() => void sync(), RESYNC_MS);
      news.start();
      await sync();
    },

    /** 裏の仕事を止める。何度呼んでもよい。 */
    async stop(): Promise<void> {
      if (timer !== null) clearInterval(timer);
      timer = null;
      feed.close();
      await Promise.all([handling, news.stop()]);
    },

    /** 地震の知らせの口に、つなごうとしているか（試験のため）。 */
    get quakeOpen(): boolean {
      return feed.isOpen;
    },
    /** 届いた知らせ（地震・ニュース）が、片付くまで待つ（試験のため）。 */
    settled: () => Promise.all([handling, news.settled()]).then(() => {}),
  };
}
