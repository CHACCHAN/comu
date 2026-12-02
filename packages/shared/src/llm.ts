import { z } from "zod";
import { homeLayoutSchema } from "./home";
import { roomNameSchema } from "./rooms";

/** 1 回に作る、部屋の絵の候補の数。 */
export const ROOM_PICTURE_COUNT = 4;
/** 「どんな絵にするか」の希望の、長さの上限（字）。 */
export const ROOM_PICTURE_HINT_MAX = 60;
/** LLM に頼める回数（家じゅうで、1 時間に。絵・配置の案を合わせて。1 回で、候補の数だけ頼む）。越えると 429 `llm_too_many`。 */
export const LLM_REQUESTS_PER_HOUR = 20;
/** 絵 1 枚（SVG の字）の、長さの上限。 */
export const ROOM_PICTURE_SVG_MAX = 20_000;

/** `GET /api/llm` の返事。`available` は、LLM（LiteLLM）の接続先が入れてあるか（つながるかは、頼んでみるまで分からない）。 */
export const llmStatusResponseSchema = z.object({
  llm: z.object({ available: z.boolean() }),
});

/** `POST /api/llm/room-pictures` の本文。部屋の名前と、どんな絵にするかの希望（無くてもよい）。 */
export const roomPicturesRequestSchema = z.object({
  name: roomNameSchema,
  hint: z.string().trim().max(ROOM_PICTURE_HINT_MAX).optional(),
});

/**
 * LLM が作った絵 1 枚。`svg` は、api が、決まった要素と属性だけを通して組み直した SVG
 * （`<svg xmlns="http://www.w3.org/2000/svg" viewBox="…">` で始まる）。画面は、`<img>` で見せ、選んだ物を画像にして保存する。
 */
export const roomPictureSchema = z.object({
  svg: z.string().min(1).max(ROOM_PICTURE_SVG_MAX),
});

/** `POST /api/llm/room-pictures` の返事。使える絵だけ（1 枚から `ROOM_PICTURE_COUNT` 枚）。 */
export const roomPicturesResponseSchema = z.object({
  pictures: z.array(roomPictureSchema).min(1).max(ROOM_PICTURE_COUNT),
});

/** 1 回に作る、ホームの配置の案の数。 */
export const HOME_LAYOUT_PROPOSAL_COUNT = 3;
/** 「どんな配置にするか」の希望の、長さの上限（字）。 */
export const HOME_LAYOUT_HINT_MAX = 60;

/** `POST /api/llm/home-layouts` の本文。どんな配置にするかの希望（無くてもよい）。 */
export const homeLayoutProposalsRequestSchema = z.object({
  hint: z.string().trim().max(HOME_LAYOUT_HINT_MAX).optional(),
});

/**
 * `POST /api/llm/home-layouts` の返事。LLM が作った、ホームの配置の案（1 つから `HOME_LAYOUT_PROPOSAL_COUNT` つ）。
 * どれも、api が、配置の決まり（重ならない・はみ出さない・小さすぎない）で確かめた物。保存はしていない。
 */
export const homeLayoutProposalsResponseSchema = z.object({
  layouts: z.array(homeLayoutSchema).min(1).max(HOME_LAYOUT_PROPOSAL_COUNT),
});

export type LlmStatusResponse = z.infer<typeof llmStatusResponseSchema>;
export type RoomPicturesRequest = z.infer<typeof roomPicturesRequestSchema>;
export type RoomPicture = z.infer<typeof roomPictureSchema>;
export type RoomPicturesResponse = z.infer<typeof roomPicturesResponseSchema>;
export type HomeLayoutProposalsRequest = z.infer<typeof homeLayoutProposalsRequestSchema>;
export type HomeLayoutProposalsResponse = z.infer<typeof homeLayoutProposalsResponseSchema>;
