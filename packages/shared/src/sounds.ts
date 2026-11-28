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
