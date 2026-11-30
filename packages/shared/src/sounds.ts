import { z } from "zod";

/**
 * 家の音の「所」。管理者が、音のファイルを入れて差し替えられる（家じゅうで同じ音になる）。
 * 入れていない所は、初めから入っている音（画面がその場で作る音）が鳴る。
 * - `ring`: 呼び出し音（呼ばれている側で、出るまで繰り返す）
 * - `ringback`: 呼び出し中の音（かけた側で、相手が出るまで繰り返す）
 * - `auto-answer`: 呼び出しに、ひとりでに出た（自動応答）
 * - `broadcast`: 放送が始まる
 * - `end`: 通話・放送が終わった
 * - `alarm`: 緊急地震速報（止めるまで、くり返す。鳴るのは、管理者が「自分で入れた音」を選んでいる時。ほかの時は、選んである comu の音 `QUAKE_ALARM_SOUNDS`）
 */
export const SOUND_SLOTS = [
  "ring",
  "ringback",
  "auto-answer",
  "broadcast",
  "end",
  "alarm",
] as const;
export const soundSlotSchema = z.enum(SOUND_SLOTS);

/** 入れられる音の形式（MP3・WAV・Ogg・M4A）。 */
export const SOUND_TYPES = ["audio/mpeg", "audio/wav", "audio/ogg", "audio/mp4"] as const;

/** 音のファイルの大きさの上限（バイト）。 */
export const SOUND_MAX_BYTES = 2 * 1024 * 1024;

/** 管理者が入れた音。`version` は、入れ替えるたびに変わる（`GET /api/sounds/:slot/file?v=<版>`）。 */
export const soundSchema = z.object({
  slot: soundSlotSchema,
  version: z.string(),
});

/** `GET /api/sounds` の返事。管理者が音を入れた所だけが並ぶ（無い所は、初めからの音）。 */
export const soundListResponseSchema = z.object({
  sounds: z.array(soundSchema),
});

/** `PUT /api/sounds/:slot` の返事。 */
export const soundResponseSchema = z.object({
  sound: soundSchema,
});

export type SoundSlot = z.infer<typeof soundSlotSchema>;
export type SoundType = (typeof SOUND_TYPES)[number];
export type Sound = z.infer<typeof soundSchema>;
export type SoundListResponse = z.infer<typeof soundListResponseSchema>;
export type SoundResponse = z.infer<typeof soundResponseSchema>;

// ---- サウンドパネル（効果音）

/**
 * サウンドパネルの、初めから入っている効果音。画面が、その場で作る（ファイルを持たない）。
 * 管理者が入れた効果音（`POST /api/sounds/effects`）は、この後に、入れた順に並ぶ。
 */
export const BUILT_IN_SOUND_EFFECT_IDS = ["pinpon", "chime", "fanfare", "boo"] as const;
export const builtInSoundEffectIdSchema = z.enum(BUILT_IN_SOUND_EFFECT_IDS);
export type BuiltInSoundEffectId = z.infer<typeof builtInSoundEffectIdSchema>;

/** 初めから入っている効果音の名前（画面と api で同じ）。 */
export const BUILT_IN_SOUND_EFFECT_NAMES: Record<BuiltInSoundEffectId, string> = {
  pinpon: "ピンポン",
  chime: "チャイム",
  fanfare: "ファンファーレ",
  boo: "ブッブー",
};

/** 効果音の id。初めから入っている物は名前の id、入れた物は uuid。 */
export const soundEffectIdSchema = z.union([builtInSoundEffectIdSchema, z.uuid()]);

/** 効果音の名前（管理者が付ける）。 */
export const SOUND_EFFECT_NAME_MAX = 20;
export const soundEffectNameSchema = z.string().trim().min(1).max(SOUND_EFFECT_NAME_MAX);

/** 管理者が入れられる効果音の数の上限（初めから入っている物は数えない）。 */
export const SOUND_EFFECT_MAX_COUNT = 30;

/**
 * サウンドパネルの効果音。
 * - `built-in`: 初めから入っている物（画面が、その場で作る）
 * - `file`: 管理者が入れた物。中身は `GET /api/sounds/effects/:id/file?v=<版>`
 */
export const soundEffectSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("built-in"), id: builtInSoundEffectIdSchema, name: z.string() }),
  z.object({ kind: z.literal("file"), id: z.uuid(), name: z.string(), version: z.string() }),
]);

/** `GET /api/sounds/effects` の返事。初めから入っている物が先、入れた物は入れた順。 */
export const soundEffectListResponseSchema = z.object({
  effects: z.array(soundEffectSchema),
});

/** `POST /api/sounds/effects?name=<名前>` の返事（本文は、音そのもの）。 */
export const soundEffectResponseSchema = z.object({
  effect: soundEffectSchema,
});

/** `POST /api/sounds/effects?name=<名前>` の問い。 */
export const addSoundEffectQuerySchema = z.object({ name: soundEffectNameSchema });

/**
 * `POST /api/sounds/effects/:id/play` の本文。宛先は、部屋（その部屋の、いまつながっているタブレットの全部）か、
 * タブレット 1 台（`deviceId`）。どちらも、鳴らした端末自身では鳴らさない。
 * 断る時: 404 `room_not_found`・`device_not_found`・`sound_effect_not_found`、409 `nobody_reachable`（鳴らせるタブレットが無い）。
 */
export const playSoundEffectRequestSchema = z.union([
  z.object({ roomId: z.uuid() }),
  z.object({ deviceId: z.uuid() }),
]);

/** `POST /api/sounds/effects/:id/play` の返事。鳴らしたタブレットの数。 */
export const playSoundEffectResponseSchema = z.object({ played: z.number().int().min(1) });

/** 効果音を鳴らした人・端末（鳴ったタブレットに、誰からかを出す）。 */
export const soundEffectSenderSchema = z.object({
  kind: z.enum(["user", "device"]),
  name: z.string(),
});

export type SoundEffect = z.infer<typeof soundEffectSchema>;
export type SoundEffectListResponse = z.infer<typeof soundEffectListResponseSchema>;
export type SoundEffectResponse = z.infer<typeof soundEffectResponseSchema>;
export type PlaySoundEffectRequest = z.infer<typeof playSoundEffectRequestSchema>;
export type PlaySoundEffectResponse = z.infer<typeof playSoundEffectResponseSchema>;
export type SoundEffectSender = z.infer<typeof soundEffectSenderSchema>;
