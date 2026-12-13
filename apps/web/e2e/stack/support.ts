// e2e の一式のうち、api と Vite 以外を受け持つ（Bun で動かす。Playwright の webServer が起動する）。
//   1. e2e 専用の DB（comu_e2e）を、無ければ作り、migration を当てる
//   2. 試験用の IdP を起動する
//   3. 試験の前の片付け（DB と Redis を空にする）を受ける口を開く
//   4. 作り物の、地震の配信（WebSocket）。試験が頼んだ知らせを、つないで来た api へ流す
//   5. 作り物の Home Assistant（カメラ・照明とスイッチ・天気・ニュースのフィード。映像は、試験のブラウザで開く「作り物のカメラ」のページが送る）
//   6. 作り物の LLM の口（部屋の絵の候補・ホームの配置の案。決まった絵か配置を返す）
// api の試験の道具（apps/api/test）は使わない。api の中身には、DB と Redis の外からだけ触る。
import {
  type FakeCameraEntity,
  type FakeCameraPictureOptions,
  type FakeFeedEntry,
  type FakeSwitchEntity,
  fakeCameraPicture,
  startFakeHomeAssistant,
} from "@comu/fake-home-assistant";
import { type FakeLlmReply, startFakeLlm } from "@comu/fake-llm";
import { startFakeOidc } from "@comu/fake-oidc";
import { RedisClient, SQL } from "bun";
import { apiEnv, FAKE_HOME_ASSISTANT, FAKE_LLM, idp, SUPPORT_PORT, stores } from "./env";

const { database, devDatabaseUrl, databaseUrl, redisUrl } = stores(process.env);

// 1. DB
const dev = new SQL(devDatabaseUrl);
const found = await dev`SELECT 1 FROM pg_database WHERE datname = ${database}`;
if (found.length === 0) await dev.unsafe(`CREATE DATABASE "${database}"`);
await dev.close();

const migrate = Bun.spawnSync(["bun", "run", "db:deploy"], {
  cwd: `${import.meta.dir}/../../../api`,
  env: { ...process.env, ...apiEnv(process.env) },
  stdout: "pipe",
  stderr: "pipe",
});
if (migrate.exitCode !== 0) {
  throw new Error(`prisma migrate deploy が失敗:\n${migrate.stdout}\n${migrate.stderr}`);
}

// 2. IdP。ブラウザは Vite のプロキシ越しに authorize を開き、api は直接つなぐ
await startFakeOidc({
  port: idp.port,
  basePath: idp.basePath,
  authorizationEndpoint: idp.authorizationEndpoint,
  clientId: idp.clientId,
  clientSecret: idp.clientSecret,
  redirectUris: [idp.redirectUri],
});

// 3. 片付け
const sql = new SQL(databaseUrl);
const redis = new RedisClient(redisUrl);

/** 全部のテーブル（migration の記録のほか）と、e2e の Redis を空にする。 */
async function resetOnce(): Promise<void> {
  const tables: Array<{ tablename: string }> = await sql`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  if (tables.length > 0) {
    const names = tables.map((table) => `"${table.tablename}"`).join(", ");
    await sql.unsafe(`TRUNCATE ${names} RESTART IDENTITY CASCADE`);
  }
  await redis.send("FLUSHDB", []);
  homeAssistant.setCameras(HA_CAMERAS);
  homeAssistant.setSwitches(HA_SWITCHES);
  homeAssistant.setDevices(FAKE_HOME_ASSISTANT.devices);
  homeAssistant.setWeathers(FAKE_HOME_ASSISTANT.weathers);
  homeAssistant.setFeeds(FAKE_HOME_ASSISTANT.feeds);
  homeAssistant.clearServiceCalls();
  homeAssistant.clearCameraSnapshots();
  homeAssistant.failServices(false);
  llm.reset();
}

const RESET_TRIES = 5;

/**
 * 片付ける。失敗したら、少し待って、やり直す。
 * 前の試験の画面を閉じた後も、api は、少しの間 DB に書いている（在席・通話の後始末）。そこへ TRUNCATE が重なると、
 * PostgreSQL が「デッドロック」として、どちらかを止めることがある（CI で、1 度起きた）。やり直せば、通る。
 */
async function reset(): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await resetOnce();
      return;
    } catch (error) {
      console.error(`e2e: 片付けが失敗（${attempt} 度目）:`, error);
      if (attempt >= RESET_TRIES) throw error;
      await Bun.sleep(200 * attempt);
    }
  }
}

/** 片付けの口の返事。失敗の訳を、試験の側でも読めるように、本文に入れる。 */
async function reply(work: () => Promise<void>): Promise<Response> {
  try {
    await work();
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ ok: false, error: String(error) }, { status: 500 });
  }
}

/**
 * 進行中のペアリングを、期限が切れたのと同じ状態にする（10 分は待てないので）。
 * api の devices モジュールが Redis に置く鍵の名前（devices:pairing:*）に頼っている。
 */
async function expirePairings(): Promise<void> {
  const keys = (await redis.send("KEYS", ["devices:pairing:*"])) as string[];
  if (keys.length > 0) await redis.send("DEL", keys);
}

// 5. Home Assistant。e2e の api は、起きた時から、ここへつないでいる
const HA_CAMERAS: FakeCameraEntity[] = [
  // リビングのカメラは、首振りできる（ONVIF の PTZ。RelativeMove と、元の向きへ戻す AbsoluteMove）
  { ...FAKE_HOME_ASSISTANT.cameras.living, ptz: "relative" },
  FAKE_HOME_ASSISTANT.cameras.entrance,
  // 古いカメラは、WebRTC で映せず、首振りは、押している間だけ動く物（ContinuousMove だけ。元の向きへは戻せない）
  { ...FAKE_HOME_ASSISTANT.cameras.hlsOnly, webrtc: false, ptz: "continuous" },
];
// 照明とスイッチは、どちらも消えている形から始める（片付けのたびに、この形に戻す）
const HA_SWITCHES: FakeSwitchEntity[] = Object.values(FAKE_HOME_ASSISTANT.switches);
const homeAssistant = await startFakeHomeAssistant({
  port: FAKE_HOME_ASSISTANT.port,
  token: FAKE_HOME_ASSISTANT.token,
  cameras: HA_CAMERAS,
  switches: HA_SWITCHES,
  devices: FAKE_HOME_ASSISTANT.devices,
  weathers: FAKE_HOME_ASSISTANT.weathers,
  feeds: FAKE_HOME_ASSISTANT.feeds,
});

// 6. LLM。e2e の api は、絵や配置の案を頼まれた時に、ここへ頼む
const llm = startFakeLlm({ port: FAKE_LLM.port, apiKey: FAKE_LLM.apiKey });

// 4. 地震の配信。タブレット（端末トークンの画面）が、管理者が「受ける」にした時だけ、ここ（`QUAKE_WS_URL`）へつなぎに来る
//    （api は、つながない）。本物は、同じ IP から 2 本までしか受けないので、試験から、受ける数を限れる（`/quake-limit`）
const QUAKE_TOPIC = "quake";
let quakeListeners = 0;
let quakeLimit = Number.POSITIVE_INFINITY;

const server = Bun.serve({
  port: SUPPORT_PORT,
  hostname: "127.0.0.1",
  websocket: {
    open(socket) {
      socket.subscribe(QUAKE_TOPIC);
      quakeListeners += 1;
    },
    close() {
      quakeListeners -= 1;
    },
    message() {},
  },
  routes: {
    "/ready": new Response("ok"),
    "/quake": {
      GET: (request, server) => {
        // 限った数を越えたら、断る（本物が、同じ IP からの 3 本目を断るのと同じ）
        if (quakeListeners >= quakeLimit) return new Response("多すぎる", { status: 429 });
        return server.upgrade(request)
          ? undefined
          : new Response("WebSocket だけ", { status: 426 });
      },
      // 試験が頼んだ知らせ（P2P地震情報の形の JSON）を、つないでいる api へ流す
      POST: async (request) => {
        server.publish(QUAKE_TOPIC, await request.text());
        return Response.json({ ok: true });
      },
    },
    "/quake-listeners": () => Response.json({ count: quakeListeners }),
    // これからつないで来る口を、いくつまで受けるか（数を書く。空は、限らない）
    "/quake-limit": {
      POST: async (request) => {
        const text = (await request.text()).trim();
        quakeLimit = text === "" ? Number.POSITIVE_INFINITY : Number(text);
        return Response.json({ ok: true });
      },
    },
    "/reset": {
      POST: () => {
        quakeLimit = Number.POSITIVE_INFINITY;
        return reply(reset);
      },
    },
    "/expire-pairings": { POST: () => reply(expirePairings) },
    // HA の様子（開いている WebRTC のつなぎの数）と、HA を変える（カメラ・照明・スイッチの状態を変える・つなぎが切れる）
    "/home-assistant": () =>
      Response.json({
        openSessions: homeAssistant.openSessions,
        sessions: homeAssistant.sessions().length,
        connections: homeAssistant.connections,
      }),
    // HA の照明とスイッチの、いまの状態（`[{ entityId, name, state }]`。state は on・off・unavailable）
    "/home-assistant/switches": () => Response.json(homeAssistant.switches()),
    "/home-assistant/state": {
      POST: async (request) => {
        const { entityId, state } = (await request.json()) as { entityId: string; state: string };
        return reply(async () => homeAssistant.setState(entityId, state));
      },
    },
    // HA の feedreader が、フィードに新しい記事を見つけた事にする（api へ、知らせが届く）
    "/home-assistant/feed": {
      POST: async (request) => {
        const { entityId, entries } = (await request.json()) as {
          entityId: string;
          entries: FakeFeedEntry[];
        };
        return reply(async () => homeAssistant.publishFeed(entityId, entries));
      },
    },
    // カメラの 1 枚（api が、車が家にあるかを確かめる時に取る絵）を決める。`picture` が null なら、絵を出せない事にする
    "/home-assistant/snapshot": {
      POST: async (request) => {
        const { entityId, picture } = (await request.json()) as {
          entityId: string;
          picture: FakeCameraPictureOptions | null;
        };
        return reply(async () =>
          homeAssistant.setCameraSnapshot(
            entityId,
            picture === null ? null : fakeCameraPicture(picture),
          ),
        );
      },
    },
    // HA が受けたサービスの呼び出し（首振り・点ける・消す）と、呼び出しを全部しくじらせる
    "/home-assistant/service-calls": () => Response.json(homeAssistant.serviceCalls()),
    "/home-assistant/fail-services": {
      POST: async (request) => {
        const { on } = (await request.json()) as { on: boolean };
        return reply(async () => homeAssistant.failServices(on));
      },
    },
    // LLM が受けた頼みと、返事の仕方（絵でない字・失敗・返事をしない）
    "/llm/requests": () => Response.json(llm.requests()),
    "/llm/reply": {
      POST: async (request) => {
        const { mode } = (await request.json()) as { mode: FakeLlmReply };
        return reply(async () => llm.reply(mode));
      },
    },
    "/home-assistant/fail-sessions": {
      POST: () =>
        reply(async () => {
          for (const session of homeAssistant.sessions()) {
            if (!session.closed) homeAssistant.failSession(session.sessionId);
          }
        }),
    },
  },
});
console.log(`e2e: 試験用の IdP ${idp.issuer}、片付けの口 ${SUPPORT_PORT}`);
