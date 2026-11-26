import { z } from "zod";

export const roomNameSchema = z.string().trim().min(1).max(40);

/**
 * 部屋の画像（管理者が入れる写真や絵。1 部屋に 1 枚）に使える形式。
 * SVG は、中に仕掛け（スクリプト）を書けるので受けない。
 */
export const ROOM_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

/** 部屋の画像の大きさの上限（バイト）。画面は、送る前に縮めるので、ふつうはずっと小さい。 */
export const ROOM_IMAGE_MAX_BYTES = 2 * 1024 * 1024;

export const roomSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /**
   * 部屋の画像の版。画像が無ければ null（その時は、名前から選んだ絵を出す）。
   * 画像を入れ替えると変わる。`GET /api/rooms/:id/image?v=<版>` で取ると、ブラウザが長く覚える。
   */
  imageVersion: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

/** `POST /api/rooms`・`PATCH /api/rooms/:id` の本文。 */
export const saveRoomRequestSchema = z.object({
  name: roomNameSchema,
});

/** `GET /api/rooms` の返事。名前の順。 */
export const roomListResponseSchema = z.object({
  rooms: z.array(roomSchema),
});

/** `POST /api/rooms`・`PATCH /api/rooms/:id`・`PUT /api/rooms/:id/image` の返事。 */
export const roomResponseSchema = z.object({
  room: roomSchema,
});

export type Room = z.infer<typeof roomSchema>;
export type RoomImageType = (typeof ROOM_IMAGE_TYPES)[number];
export type SaveRoomRequest = z.infer<typeof saveRoomRequestSchema>;
export type RoomListResponse = z.infer<typeof roomListResponseSchema>;
export type RoomResponse = z.infer<typeof roomResponseSchema>;
