import { z } from "zod";

export const deviceNameSchema = z.string().trim().min(1).max(40);

/**
 * 誰も触らないまま、ディスプレイを暗くするまでの秒数。null は「暗くしない」。
 * 効くのは、タブレットのアプリ（APK）の中だけ（ブラウザは、明るさを変えられない）。
 */
export const dimAfterSecondsSchema = z.number().int().min(10).max(86_400).nullable();

/** 暗くした時の、ディスプレイの明るさ（%）。0 は、その端末で出せる、いちばん暗い明るさ。 */
export const dimBrightnessSchema = z.number().int().min(0).max(100);

/**
 * 通話の音量（%）。通話の間、Android は音を「通話の音」に切り替える（エコーを消すため。止められない）。
 * タブレットのアプリ（APK）は、通話が始まった時に、通話の音量を、この大きさにする。ブラウザでは効かない。
 */
export const callVolumeSchema = z.number().int().min(0).max(100);

/** 通話の音量の、初めの値（古い api が返さない時も、これ）。 */
export const DEFAULT_CALL_VOLUME = 80;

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
  /** 通話の音量（%）。古い api は返さない（その時は `DEFAULT_CALL_VOLUME`）。 */
  callVolume: callVolumeSchema.optional(),
  /** 最後に見えた時刻（端末トークンで api を呼んだ時と、最後の WebSocket が切れた時に書く）。まだ無ければ null。 */
  lastSeenAt: z.iso.datetime().nullable(),
  /**
   * その端末のアプリ（APK）が、最後に名乗った版（例: `1.2.3`）。アプリでない（ブラウザで開いた）・まだ名乗っていなければ null。
   * 古い api は返さない。古いかは `isTabletAppOutdated` で見る。
   */
  appVersion: z.string().nullable().optional(),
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
    callVolume: callVolumeSchema.optional(),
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
