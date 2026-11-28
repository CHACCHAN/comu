import { z } from "zod";

export const deviceNameSchema = z.string().trim().min(1).max(40);

/**
 * 誰も触らないまま、ディスプレイを暗くするまでの秒数。null は「暗くしない」。
 * 効くのは、タブレットのアプリ（APK）の中だけ（ブラウザは、明るさを変えられない）。
 */
export const dimAfterSecondsSchema = z.number().int().min(10).max(86_400).nullable();

/** 暗くした時の、ディスプレイの明るさ（%）。0 は、その端末で出せる、いちばん暗い明るさ。 */
export const dimBrightnessSchema = z.number().int().min(0).max(100);

export const deviceSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  roomId: z.uuid(),
  /** 通話の呼び出しに、人が出るのを待たずに出るか（自動応答）。 */
  autoAnswer: z.boolean(),
  dimAfterSeconds: dimAfterSecondsSchema,
  dimBrightness: dimBrightnessSchema,
  /** 画面のボタンを押した時に、音を鳴らすか。古い api は返さない（その時は、鳴らす）。 */
  tapSound: z.boolean().optional(),
  /** 端末トークンで最後に api を呼んだ時刻。まだ無ければ null。 */
  lastSeenAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});

/** `PATCH /api/devices/:id` の本文。変えるものだけを入れる（どれか 1 つは要る）。 */
export const updateDeviceRequestSchema = z
  .object({
    name: deviceNameSchema.optional(),
    roomId: z.uuid().optional(),
    autoAnswer: z.boolean().optional(),
    dimAfterSeconds: dimAfterSecondsSchema.optional(),
    dimBrightness: dimBrightnessSchema.optional(),
    tapSound: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((value) => value !== undefined), {
    message: "変えるものが、どれか 1 つは要る",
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
