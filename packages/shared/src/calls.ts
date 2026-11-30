import { z } from "zod";

/** 呼び出してから、誰も出ないまま通話を終えるまでの秒数。 */
export const CALL_RING_SECONDS = 45;

/**
 * 通話の種類。
 * - `call`: 双方向（音声・カメラ）。受ける側は、呼び出し音が鳴って人が出る（自動応答の端末は、すぐ入る）。
 * - `broadcast`: 一方向（かけた側 → 宛先）。受ける側は、すぐ入って流れる。送れるのは、かけた側だけ。
 */
export const callKindSchema = z.enum(["call", "broadcast"]);

/**
 * 宛先。部屋を選ぶと、その部屋の端末の全部が宛先になる。
 * `user` は、ログインして画面を開いている人（スマホ・パソコン）。その人の開いている画面の全部が鳴り、
 * どれか 1 つで出ると、ほかは鳴りやむ。人にかけられるのは、通話（`call`）だけ（放送は、端末にだけ流れる）。
 * `all` と `rooms` に、人は入らない。
 */
export const callTargetSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("device"), deviceId: z.uuid() }),
  z.object({ type: z.literal("rooms"), roomIds: z.array(z.uuid()).min(1).max(50) }),
  z.object({ type: z.literal("all") }),
  z.object({ type: z.literal("user"), userId: z.uuid() }),
]);

/**
 * `POST /api/calls` の本文。
 * 断る時: 400（人への放送）、404 `target_not_found`（宛先が無い）、409 `already_in_call`（自分がもう通話の中）、
 * 409 `nobody_reachable`（宛先に、つながっていて空いている端末・人がいない。自分自身も呼べない）、
 * 503 `media_unavailable`（LiveKit が使えない）。
 */
export const startCallRequestSchema = z
  .object({
    kind: callKindSchema,
    target: callTargetSchema,
  })
  .refine((request) => request.kind === "call" || request.target.type !== "user", {
    path: ["target"],
    message: "人にかけられるのは、通話だけ",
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
  /**
   * `caller` は、かけた側。`callee` は、そのほかの全部（呼び出された側と、途中から入った側）。
   * 同じ端末・同じ人の行が、1 つの通話に 2 つ以上あることがある（出なかった・切った後で、途中から入り直した時。
   * 入り直すたびに、新しい行が足される）。「いまの自分」は、`ringing` か `joined` の行。無ければ、いちばん後ろの行。
   */
  role: z.enum(["caller", "callee"]),
  /** 端末（タブレット）なら、その id。利用者なら null。受ける側は、端末のことも、利用者のこともある。 */
  deviceId: z.uuid().nullable(),
  /** 利用者（ブラウザ）なら、その id。端末なら null。 */
  userId: z.uuid().nullable(),
  /** 通話を始めた時の、端末か利用者の名前。 */
  name: z.string(),
  /** 端末なら、通話を始めた時に置いてあった部屋。利用者なら null。 */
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

/**
 * `POST /api/calls`（かける）・`POST /api/calls/:id/answer`（出る）・`POST /api/calls/:id/join`（途中から入る）の返事。
 *
 * 途中から入る（`join`）: 始まっている通話（`kind` が `call`、`status` が `active`）に、呼ばれていない端末・人も入れる
 * （出なかった・断った・切った後で、入り直すのも同じ）。まだ呼び出されている最中の相手が呼ぶと、「出る」と同じになる。
 * 断る時: 404 `call_not_found`、409 `call_ended`、409 `not_joinable`（放送・まだ誰も出ていない通話）、
 * 409 `already_in_call`（自分が、もうどこかの通話の中）。
 */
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
 * 「自分」は利用者か端末で、ブラウザやタブごとではない（同じ利用者が別のブラウザでかけた・出た通話も返る）。
 */
export const currentCallResponseSchema = z.object({
  call: callSchema.nullable(),
});

/**
 * `GET /api/calls/ongoing` の返事。家の中で、いま続いている通話と放送の全部（呼び出している最中の物も。古い順）。
 * ログインした人と、登録済みの端末なら、誰でも読める（「誰が、どことつないでいるか」を画面に出すため）。
 * 変わった時は、合図 `{ type: "changed", topic: "calls" }` が全部の画面に届くので、取り直す。
 */
export const ongoingCallsResponseSchema = z.object({
  calls: z.array(callSchema),
});

/**
 * 出られなかった呼び出し（不在着信）の 1 件。自分（端末・人）が呼ばれ、誰も出ないまま終わった通話
 * （呼び出しの期限が過ぎた・かけた側がやめた）。放送と、すぐにやめた呼び出し（押し間違い）は入らない。
 * ほかの誰か（同じ部屋のもう 1 台など）が出た通話も入らない。
 */
export const missedCallSchema = z.object({
  callId: z.uuid(),
  /** かけた側（通話を始めた時の写し）。端末か人の、どちらか一方。 */
  from: z.object({
    deviceId: z.uuid().nullable(),
    userId: z.uuid().nullable(),
    name: z.string(),
    roomId: z.uuid().nullable(),
    roomName: z.string().nullable(),
  }),
  /** 呼び出しが始まった時刻。 */
  at: z.iso.datetime(),
});

/**
 * `GET /api/calls/missed` の返事。自分への不在着信のうち、まだ片付けていない物（新しい順。7 日より前の物は入らない。
 * 多くても 20 件）。変わった時（新しく来た・ほかの画面で片付けた）は、合図 `{ type: "changed", topic: "calls" }` が届く。
 */
export const missedCallsResponseSchema = z.object({
  calls: z.array(missedCallSchema),
});

/**
 * `POST /api/calls/missed/dismiss` の本文。`until` までに始まった不在着信を「見た」として片付ける（204）。
 * 画面が見ていた間より後に来た物は、残す。人は、開いている画面の全部で片付く。
 */
export const dismissMissedCallsRequestSchema = z.object({
  until: z.iso.datetime(),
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
export type OngoingCallsResponse = z.infer<typeof ongoingCallsResponseSchema>;
export type MissedCall = z.infer<typeof missedCallSchema>;
export type MissedCallsResponse = z.infer<typeof missedCallsResponseSchema>;
export type DismissMissedCallsRequest = z.infer<typeof dismissMissedCallsRequestSchema>;
