import { z } from "zod";

// 部屋に置くカメラ。カメラそのもの（ONVIF の IP・アカウント）は、Home Assistant（HA）の画面で足し、
// comu の管理者は、HA にあるカメラ（camera.* のエンティティ）を選んで、部屋に置く。
// 映像は、HA の WebRTC（go2rtc）から画面へ直に流れる。つなぎの取り次ぎ（offer / answer）は api がする
// （`POST /api/cameras/:id/webrtc`）。画面は、HA にも、HA のトークンにも触らない。

export const cameraNameSchema = z.string().trim().min(1).max(40);

/** HA のカメラのエンティティ（`camera.living_room` など）。 */
export const cameraEntityIdSchema = z
  .string()
  .max(255)
  .regex(/^camera\.[a-z0-9_]+$/);

export const cameraSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  roomId: z.uuid(),
  /** HA のカメラのエンティティ。 */
  entityId: z.string(),
  /** いま映せそうか（HA につながっていて、HA でカメラが使える）。映せない時も、部屋には出す。 */
  available: z.boolean(),
  /** 首振り（上下左右）できるか。HA が「このカメラは首振りできる」と言っている時だけ true（いまは ONVIF の PTZ） */
  panTilt: z.boolean(),
  /** 首振りを、元の向き（真ん中）に戻せるか。HA が「向きを数で決めて動かせる」（ONVIF の AbsoluteMove）と言っている時だけ true */
  panTiltHome: z.boolean(),
  createdAt: z.iso.datetime(),
});

/** `POST /api/cameras` の本文。エンティティは、いま HA にある物だけ。1 台のカメラは、1 つの部屋にだけ置ける。 */
export const createCameraRequestSchema = z.object({
  name: cameraNameSchema,
  roomId: z.uuid(),
  entityId: cameraEntityIdSchema,
});

/** 首振りの向き。1 回押すと、その向きへ少し（決まった幅だけ）動く。 */
export const CAMERA_PAN_TILT_DIRECTIONS = ["left", "right", "up", "down"] as const;
export const cameraPanTiltDirectionSchema = z.enum(CAMERA_PAN_TILT_DIRECTIONS);

/** 首振りの動かし方。向き（1 歩）か、`home`（元の向き＝真ん中へ戻す。`panTiltHome` のカメラだけ）。 */
export const cameraPanTiltMoveSchema = z.enum([...CAMERA_PAN_TILT_DIRECTIONS, "home"]);

/**
 * `POST /api/cameras/:id/pan-tilt` の本文。見られる人と端末の全部が動かせる。HA が受け取るのを待ってから（10 秒まで）、204 を返す。
 * 断る時: 404 `camera_not_found`、422 `camera_cannot_pan_tilt`（首振りできない・元の向きに戻せない）・
 * `camera_not_in_home_assistant`、502 `camera_pan_tilt_failed`、503 `home_assistant_unavailable`。
 */
export const cameraPanTiltRequestSchema = z.object({ direction: cameraPanTiltMoveSchema });

/** `PATCH /api/cameras/:id` の本文。変えるものだけを入れる（どれか 1 つは要る）。 */
export const updateCameraRequestSchema = z
  .object({
    name: cameraNameSchema.optional(),
    roomId: z.uuid().optional(),
    entityId: cameraEntityIdSchema.optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: "変えるものが無い",
  });

export const cameraListResponseSchema = z.object({ cameras: z.array(cameraSchema) });
export const cameraResponseSchema = z.object({ camera: cameraSchema });

/**
 * api と HA のつながり。
 * unconfigured＝HA の URL とトークンが入っていない、connecting＝つなぎに行っている、
 * auth_failed＝トークンが断られた、unreachable＝届かない（つなぎ直し続けている）。
 */
export const HOME_ASSISTANT_STATUSES = [
  "unconfigured",
  "connecting",
  "connected",
  "auth_failed",
  "unreachable",
] as const;
export const homeAssistantStatusSchema = z.enum(HOME_ASSISTANT_STATUSES);

/** HA にあるカメラ（管理者が、部屋に置く物を選ぶ）。 */
export const cameraSourceSchema = z.object({
  entityId: z.string(),
  /** HA での名前（friendly_name。無ければエンティティ） */
  name: z.string(),
  /** HA で、いま使えるか（unavailable でない） */
  available: z.boolean(),
  /** もう comu のどこかの部屋に置いてあるカメラの id（無ければ null） */
  cameraId: z.uuid().nullable(),
});

/**
 * HA にある機器のうち、カメラも照明もスイッチも無い物（センサーなど）。
 * 部屋には置けないが、管理者が選ぶ一覧には、置けない物として（グレーで）出す（利用者が決めた）。
 * 照明とスイッチのある機器は、ここには入らない（`GET /api/switches/sources` で、置ける物として出る）。
 */
export const homeAssistantDeviceSchema = z.object({
  /** HA の機器（デバイスの登録簿）の id */
  id: z.string(),
  /** HA での名前（利用者が付けた名前か、機器の名前） */
  name: z.string(),
  /** メーカーと型番（HA が知っている物だけ。どちらも無ければ null） */
  detail: z.string().nullable(),
});

/** `GET /api/cameras/sources`（管理者だけ）の答え。 */
export const cameraSourcesResponseSchema = z.object({
  status: homeAssistantStatusSchema,
  /** HA にあるカメラ（置ける物） */
  sources: z.array(cameraSourceSchema),
  /** HA にある、カメラも照明もスイッチも無い機器（置けない）。HA のトークンが、機器の登録簿を読めない時は空 */
  otherDevices: z.array(homeAssistantDeviceSchema),
});

/** WebRTC の ICE の候補（ブラウザの `RTCIceCandidateInit` と同じ形）。 */
export const iceCandidateSchema = z.object({
  candidate: z.string().max(2048),
  sdpMid: z.string().max(64).nullish(),
  sdpMLineIndex: z.number().int().min(0).max(255).nullish(),
  usernameFragment: z.string().max(256).nullish(),
});
export type IceCandidate = z.infer<typeof iceCandidateSchema>;

/** SDP の長さの上限。 */
export const CAMERA_SDP_MAX_LENGTH = 64 * 1024;

/**
 * `POST /api/cameras/:id/webrtc` の本文。画面の offer（受けるだけ・映像だけ）。
 * 画面は、自分の ICE の候補を集め終わってから（か、少し待ってから）、候補を入れた SDP を送る（後から候補は送らない）。
 */
export const cameraOfferRequestSchema = z.object({
  offer: z.string().min(1).max(CAMERA_SDP_MAX_LENGTH),
});

/**
 * `POST /api/cameras/:id/webrtc` の答えの流れ（NDJSON。1 行に 1 つ）。画面が流れを閉じると、api は HA のつなぎを閉じる。
 * HA の側で終わった・HA とのつながりが切れた時は、`error` を送ってから、流れを終える。
 * 知らない `type` の行は、飛ばす（後で種類を足しても、古い画面が壊れない）。
 */
export const cameraSignalSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("answer"), answer: z.string() }),
  z.object({ type: z.literal("candidate"), candidate: iceCandidateSchema }),
  z.object({ type: z.literal("error"), code: z.string(), message: z.string().optional() }),
]);
export type CameraSignal = z.infer<typeof cameraSignalSchema>;

/** 流れの 1 行に直す（api）。 */
export function encodeCameraSignal(signal: CameraSignal): string {
  return `${JSON.stringify(signal)}\n`;
}

/**
 * 届いた字（バイトを TextDecoder で字にした物）を、行ごとの合図に分ける（画面）。ちぎれて届いた行は、次に届くまで持っておく。
 * 読めない行・知らない種類の行・空の行（流れを保つための物）は、飛ばす。
 */
export class CameraSignalReader {
  private buffered = "";

  push(text: string): CameraSignal[] {
    this.buffered += text;
    const lines = this.buffered.split("\n");
    this.buffered = lines.pop() ?? "";
    const signals: CameraSignal[] = [];
    for (const line of lines) {
      if (line.trim() === "") continue;
      try {
        const parsed = cameraSignalSchema.safeParse(JSON.parse(line));
        if (parsed.success) signals.push(parsed.data);
      } catch {
        // 読めない行は、飛ばす
      }
    }
    return signals;
  }
}

export type Camera = z.infer<typeof cameraSchema>;
export type CreateCameraRequest = z.infer<typeof createCameraRequestSchema>;
export type UpdateCameraRequest = z.infer<typeof updateCameraRequestSchema>;
export type CameraPanTiltDirection = z.infer<typeof cameraPanTiltDirectionSchema>;
export type CameraPanTiltMove = z.infer<typeof cameraPanTiltMoveSchema>;
export type CameraPanTiltRequest = z.infer<typeof cameraPanTiltRequestSchema>;
export type HomeAssistantStatus = z.infer<typeof homeAssistantStatusSchema>;
export type CameraSource = z.infer<typeof cameraSourceSchema>;
export type HomeAssistantDevice = z.infer<typeof homeAssistantDeviceSchema>;
export type CameraListResponse = z.infer<typeof cameraListResponseSchema>;
export type CameraResponse = z.infer<typeof cameraResponseSchema>;
export type CameraSourcesResponse = z.infer<typeof cameraSourcesResponseSchema>;
