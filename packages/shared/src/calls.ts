import { z } from "zod";

/** 呼び出してから、誰も出ないまま通話を終えるまでの秒数。 */
export const CALL_RING_SECONDS = 45;

/**
 * 通話の種類。
 * - `call`: 双方向（音声・カメラ）。受ける側は、呼び出し音が鳴って人が出る（自動応答の端末は、すぐ入る）。
 * - `broadcast`: 一方向（かけた側 → 宛先）。受ける側は、すぐ入って流れる。送れるのは、かけた側だけ。
 */
export const callKindSchema = z.enum(["call", "broadcast"]);

/** 宛先。部屋を選ぶと、その部屋の端末の全部が宛先になる。 */
export const callTargetSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("device"), deviceId: z.uuid() }),
  z.object({ type: z.literal("rooms"), roomIds: z.array(z.uuid()).min(1).max(50) }),
  z.object({ type: z.literal("all") }),
]);

/**
 * `POST /api/calls` の本文。
 * 断る時: 404 `target_not_found`（宛先が無い）、409 `already_in_call`（自分がもう通話の中）、
 * 409 `nobody_reachable`（宛先に、つながっていて空いている端末が無い）、503 `media_unavailable`（LiveKit が使えない）。
 */
export const startCallRequestSchema = z.object({
  kind: callKindSchema,
  target: callTargetSchema,
});

/**
 * 通話の中の 1 人（1 台）の状態。
 * - `ringing`: 呼び出されている（まだ入っていない）
 * - `joined`: 入っている。かけた側は、最初からこれ
 * - `declined`: 出ないと答えた
 * - `missed`: 出ないまま、呼び出しが終わった
 * - `left`: 入った後で、出た（切った・切れた）
 */
export const callParticipantStateSchema = z.enum([
  "ringing",
  "joined",
  "declined",
  "missed",
  "left",
]);

export const callParticipantSchema = z.object({
  /** LiveKit の中での名乗り（identity）も、この id。 */
  id: z.uuid(),
  role: z.enum(["caller", "callee"]),
  /** 端末（タブレット）なら、その id。利用者なら null。 */
  deviceId: z.uuid().nullable(),
  /** 利用者（ブラウザ）なら、その id。端末なら null。 */
  userId: z.uuid().nullable(),
  /** 通話を始めた時の、端末か利用者の名前。 */
  name: z.string(),
  /** 端末なら、通話を始めた時に置いてあった部屋。 */
  roomId: z.uuid().nullable(),
  roomName: z.string().nullable(),
  state: callParticipantStateSchema,
  /** 受ける側が、人が出るのを待たずに入るか（放送、または自動応答にしてある端末への通話）。 */
  autoJoin: z.boolean(),
});

/**
 * 通話の状態。
 * - `ringing`: かけた側だけが入っていて、受ける側を呼び出している
 * - `active`: 受ける側が 1 台でも入った
 * - `ended`: 終わった（`endReason` に理由）
 */
export const callStatusSchema = z.enum(["ringing", "active", "ended"]);

/**
 * 終わった理由。
 * - `hung_up`: 始まった後で、誰かが切って、残りが 1 台以下になった（放送は、かけた側が切った）
 * - `cancelled`: 誰も出る前に、かけた側がやめた
 * - `declined`: 受ける側の全部が、出ないと答えた
 * - `no_answer`: 誰も出ないまま `CALL_RING_SECONDS` が過ぎた
 * - `failed`: api か LiveKit の中の失敗
 */
export const callEndReasonSchema = z.enum([
  "hung_up",
  "cancelled",
  "declined",
  "no_answer",
  "failed",
]);

export const callSchema = z.object({
  /** LiveKit の部屋の名前も、この id。 */
  id: z.uuid(),
  kind: callKindSchema,
  status: callStatusSchema,
  endReason: callEndReasonSchema.nullable(),
  participants: z.array(callParticipantSchema),
  createdAt: z.iso.datetime(),
  /** この時刻まで呼び出す。 */
  ringUntil: z.iso.datetime(),
  answeredAt: z.iso.datetime().nullable(),
  endedAt: z.iso.datetime().nullable(),
});

/** LiveKit の部屋に入るためのもの。`token` はその通話の、その 1 人だけのもの。 */
export const callMediaSchema = z.object({
  /** 端末（画面）から見た LiveKit の URL（wss://…）。 */
  url: z.string().min(1),
  token: z.string().min(1),
  /** 自分の音声・カメラを送れるか（放送を受ける側は false）。 */
  canPublish: z.boolean(),
});

/** `POST /api/calls`（かける）と `POST /api/calls/:id/answer`（出る）の返事。 */
export const joinCallResponseSchema = z.object({
  call: callSchema,
  media: callMediaSchema,
});

/** `POST /api/calls/:id/decline`（出ない）と `POST /api/calls/:id/leave`（切る・やめる）の返事。 */
export const callResponseSchema = z.object({
  call: callSchema,
});

/**
 * `GET /api/calls/current` の返事。自分が `ringing` か `joined` の通話（無ければ null）。
 * 画面を開き直した時に、鳴っている呼び出しを取り戻すために使う。
 * 「自分」は利用者か端末で、ブラウザやタブごとではない（同じ利用者が別のブラウザでかけた通話も返る）。
 */
export const currentCallResponseSchema = z.object({
  call: callSchema.nullable(),
});

export type CallKind = z.infer<typeof callKindSchema>;
export type CallTarget = z.infer<typeof callTargetSchema>;
export type StartCallRequest = z.infer<typeof startCallRequestSchema>;
export type CallParticipantState = z.infer<typeof callParticipantStateSchema>;
export type CallParticipant = z.infer<typeof callParticipantSchema>;
export type CallStatus = z.infer<typeof callStatusSchema>;
export type CallEndReason = z.infer<typeof callEndReasonSchema>;
export type Call = z.infer<typeof callSchema>;
export type CallMedia = z.infer<typeof callMediaSchema>;
export type JoinCallResponse = z.infer<typeof joinCallResponseSchema>;
export type CallResponse = z.infer<typeof callResponseSchema>;
export type CurrentCallResponse = z.infer<typeof currentCallResponseSchema>;
