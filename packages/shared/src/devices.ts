import { z } from "zod";

export const deviceNameSchema = z.string().trim().min(1).max(40);

export const deviceSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  roomId: z.uuid(),
  /** 端末トークンで最後に api を呼んだ時刻。まだ無ければ null。 */
  lastSeenAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});

/** `PATCH /api/devices/:id` の本文。変えるものだけを入れる（どちらか 1 つは要る）。 */
export const updateDeviceRequestSchema = z
  .object({
    name: deviceNameSchema.optional(),
    roomId: z.uuid().optional(),
  })
  .refine((v) => v.name !== undefined || v.roomId !== undefined, {
    message: "name か roomId のどちらかが要る",
  });

/** `GET /api/devices` の返事。作った順。 */
export const deviceListResponseSchema = z.object({
  devices: z.array(deviceSchema),
});

/** `PATCH /api/devices/:id` の返事。 */
export const deviceResponseSchema = z.object({
  device: deviceSchema,
});

export type Device = z.infer<typeof deviceSchema>;
export type UpdateDeviceRequest = z.infer<typeof updateDeviceRequestSchema>;
export type DeviceListResponse = z.infer<typeof deviceListResponseSchema>;
export type DeviceResponse = z.infer<typeof deviceResponseSchema>;
