import { CALL_RING_SECONDS } from "@comu/shared";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  PORT: z.coerce.number().int().positive().default(3000),
  /** 利用者のブラウザから見た comu の origin（例: https://comu.example.com）。 */
  PUBLIC_ORIGIN: z.url().transform((url) => new URL(url).origin),
  OIDC_ISSUER: z.url(),
  OIDC_CLIENT_ID: z.string().min(1),
  OIDC_CLIENT_SECRET: z.string().min(1),
  /** このグループに入っている利用者を管理者にする（ID トークンの groups）。 */
  OIDC_ADMIN_GROUP: z.string().min(1).default("comu-admins"),
  /** api から見た LiveKit（部屋の操作に使う。例: http://livekit:7880）。 */
  LIVEKIT_URL: z.url(),
  /** 端末（画面）から見た LiveKit（例: wss://comu.example.com）。通話に入る時に、画面へ渡す。 */
  LIVEKIT_PUBLIC_URL: z.url(),
  LIVEKIT_API_KEY: z.string().min(1),
  LIVEKIT_API_SECRET: z.string().min(32),
  /**
   * api から見た Home Assistant（例: http://homeassistant:8123）。必ず要る（利用者が決めた。2026-12-01）:
   * comu は、家の外・家の中の物（天気・ニュース・カメラ）を、HA を窓口にして取る。無ければ、api は起きない。
   * HA が止まっている・届かない間は、api は動き続け、つなぎ直し続ける（画面は「Home Assistant に届きません」）。
   */
  HOME_ASSISTANT_URL: z.url(),
  /** HA の「長期間有効なアクセストークン」（管理者の物。ニュースの記事の知らせを受けるのに要る）。api だけが持ち、画面には渡さない。 */
  HOME_ASSISTANT_TOKEN: z.string().min(1),
  /** 呼び出してから、誰も出ないまま通話を終えるまでの秒数（試験で短くする時だけ変える）。 */
  CALL_RING_SECONDS: z.coerce.number().int().positive().default(CALL_RING_SECONDS),
  /**
   * 地震の知らせ（緊急地震速報・地震情報）を受ける口。P2P地震情報の WebSocket。
   * つなぐのはタブレットで、api は、この URL をタブレットに教えるだけ（`GET /api/home/quake`）。
   * 教えるのは、管理者が「地震の知らせ」を入れている間だけ。試験では、作り物の口に向ける。
   */
  QUAKE_WS_URL: z.url().default("wss://api.p2pquake.net/v2/ws"),
  /**
   * api から見た LLM の窓口（LiteLLM。OpenAI と同じ形の API。例: http://litellm:4000）。部屋の絵の候補を作るのに使う。
   * URL かモデルの名前の片方でも無ければ、LLM は使わない（画面に「絵を作る」が出ない）。
   */
  LLM_BASE_URL: z.url().optional(),
  /** LiteLLM に登録してある、モデルの名前。 */
  LLM_MODEL: z.string().min(1).optional(),
  /** LiteLLM の鍵。api だけが持ち、画面には渡さない。鍵の要らない LiteLLM なら、無くてよい。 */
  LLM_API_KEY: z.string().min(1).optional(),
  /**
   * モデルに、どれだけ考えさせるか（`reasoning_effort` として送る。例: low・medium・high・max）。
   * 使える値は、モデルと LiteLLM が決める。無ければ、送らない（モデルの既定）。
   */
  LLM_EFFORT: z.string().min(1).optional(),
  /**
   * 絵の特徴を取るモデル（ONNX のファイル。DINOv3 ViT-S/16 など）の場所。「車が家にあるか」を、カメラの絵から決めるのに使う。
   * 無い・読めない時は、絵の特徴は取らない（画面に、その働きが出ない）。イメージには入れず、ボリュームで渡す。
   */
  VISION_MODEL_PATH: z.string().min(1).optional(),
  /** 車が家にあるかを、確かめる間（秒）。 */
  CAR_CHECK_SECONDS: z.coerce.number().int().positive().default(60),
  /** ビルド済みの画面（apps/web/dist）の場所。本番のイメージが入れる。あれば、api が画面も配る（開発では Vite が配る）。 */
  WEB_DIST: z.string().min(1).optional(),
});

/** 起動の時に 1 度だけ確かめた環境変数。足りなければここで止まる。 */
export const env = schema.parse(process.env);
