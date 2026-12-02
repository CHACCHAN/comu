// home モジュールの組み立て: ルートと、裏で動く仕事（Home Assistant から届くニュースの記事を覚える）。
// 地震の知らせは、api は P2P地震情報につながない（利用者が決めた。2026-12-02）: タブレットが直につなぎ、受けた物を
// `POST /api/home/quake` で渡す。api は、それを家の設定で絞り、同じ物を 1 度だけにして `home.alert` に出す
// （画面へ送るのは `realtime` で、タブレットにだけ。直につなげなかったタブレットにも、これで届く）。
import { quakeIdOf, toAlert } from "@comu/shared";
import { events } from "../../platform/events";
import { redis } from "../../platform/redis";
import { readQuakeSettings } from "./board";
import { createNews } from "./news";
import type { HomePorts } from "./ports";
import { createHomeRoutes } from "./routes";
import { createWeather } from "./weather";

/** 同じ知らせを、もう 1 度送らない長さ（秒）。 */
const SEEN_SECONDS = 15 * 60;

export type HomeOptions = HomePorts & {
  /** タブレットがつなぐ、地震の知らせの口（P2P地震情報の WebSocket）。api は、つながない。 */
  quakeUrl: string;
  /** いまの時。試験で代える。 */
  now?: () => number;
};

export function createHome(options: HomeOptions) {
  /** 渡された知らせを、順に片付ける（続報が、前の報を追い越さない）。 */
  let handling: Promise<void> = Promise.resolve();

  const news = createNews(options, { now: options.now });

  /**
   * タブレットが渡した知らせ（P2P地震情報の JSON）を、家の設定で絞って、`home.alert` に出す。
   * 同じ物は、何台ものタブレットから届く。Redis で、先に取った 1 つだけが送る。知らせにならない物は、捨てる。
   */
  async function handle(raw: unknown): Promise<void> {
    // 多くは、関わりのない物（各地域のピア数など）。タブレットは渡さないが、DB を見る前に捨てる
    const id = quakeIdOf(raw);
    if (id === null) return;
    try {
      const alert = toAlert(raw, await readQuakeSettings());
      if (alert === null) return;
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

  return {
    routes: createHomeRoutes({
      weather: createWeather(options, { now: options.now }),
      news,
      quake: {
        url: options.quakeUrl,
        relay: (raw) => {
          handling = handling.then(() => handle(raw));
          return handling;
        },
      },
    }),

    /** 裏の仕事を始める。何度呼んでもよい。 */
    async start(): Promise<void> {
      news.start();
    },

    /** 裏の仕事を止める。何度呼んでもよい。 */
    async stop(): Promise<void> {
      await Promise.all([handling, news.stop()]);
    },

    /** 届いた知らせ（地震・ニュース）が、片付くまで待つ（試験のため）。 */
    settled: () => Promise.all([handling, news.settled()]).then(() => {}),
  };
}
