import { z } from "zod";

export const roomNameSchema = z.string().trim().min(1).max(40);

export const roomSchema = z.object({
  id: z.uuid(),
  name: z.string(),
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

/** `POST /api/rooms`・`PATCH /api/rooms/:id` の返事。 */
export const roomResponseSchema = z.object({
  room: roomSchema,
});

export type Room = z.infer<typeof roomSchema>;
export type SaveRoomRequest = z.infer<typeof saveRoomRequestSchema>;
export type RoomListResponse = z.infer<typeof roomListResponseSchema>;
export type RoomResponse = z.infer<typeof roomResponseSchema>;
