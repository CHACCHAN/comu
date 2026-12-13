import { z } from "zod";

// 車が家にあるか。管理者が選んだカメラの絵から、api が特徴ベクトルを取り、覚えた見本（「車がある時」「ない時」）と比べて決める。
// 絵と見本は api の外へは出さず（見本の小さな絵は、管理者だけが見られる）、画面には、決めた結果だけを渡す。

/** 車の様子。`home`＝ある、`away`＝ない（ほかの車が停まっている時も）、`unknown`＝分からない。 */
export const CAR_STATES = ["home", "away", "unknown"] as const;
export const carStateSchema = z.enum(CAR_STATES);

/** 見本の種類。`home`＝自分の車がある時の絵、`away`＝ない時の絵。 */
export const CAR_LABELS = ["home", "away"] as const;
export const carLabelSchema = z.enum(CAR_LABELS);

/** 1 つの種類に覚えられる見本の数。 */
export const CAR_REFERENCE_LIMIT = 20;

/** 絵の中の、見る範囲（左上と、幅・高さ。どれも、絵の幅・高さに対する割合 0〜1）。 */
export const carRegionSchema = z
  .object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().min(0.05).max(1),
    height: z.number().min(0.05).max(1),
  })
  .refine((r) => r.x + r.width <= 1.0001 && r.y + r.height <= 1.0001, {
    message: "範囲が、絵からはみ出している",
  });

/**
 * `GET /api/car` の中身（見られる人と端末の全部）。
 * `enabled`＝api が、絵の特徴を取れる（モデルが入っている）。false なら、画面は、この働きを出さない。
 * `watching`＝カメラを選んであり、「ある時」「ない時」の見本が 1 枚ずつ以上ある。false の間、`state` は `unknown`。
 */
export const carSchema = z.object({
  enabled: z.boolean(),
  watching: z.boolean(),
  state: carStateSchema,
  /** いまの様子になった時。`unknown` の時や、まだ決まっていない時は null */
  since: z.iso.datetime().nullable(),
  /** 最後に確かめた時。まだなら null */
  checkedAt: z.iso.datetime().nullable(),
});
export const carResponseSchema = z.object({ car: carSchema });

/** 覚えた見本の 1 枚。小さな絵は `GET /api/car/references/:id/picture`。 */
export const carReferenceSchema = z.object({
  id: z.uuid(),
  label: carLabelSchema,
  createdAt: z.iso.datetime(),
});

/**
 * 確かめた 1 回の結果。`state` は、その 1 枚だけで決めた答え（`GET /api/car` の `state` は、同じ答えが 2 回続いてから変わる）。
 * `homeScore`・`awayScore` は、その種類の見本との近さ（cos。-1〜1）の、いちばん大きい物。見本が無ければ null。
 */
export const carCheckSchema = z.object({
  state: carStateSchema,
  homeScore: z.number().nullable(),
  awayScore: z.number().nullable(),
  at: z.iso.datetime(),
});

/** `GET /api/car/watch`（管理者だけ）の中身。 */
export const carWatchSchema = z.object({
  /** 見るカメラ（部屋に置いたカメラの id）。選んでいなければ null */
  cameraId: z.uuid().nullable(),
  /** 見る範囲。null は、絵の全部 */
  region: carRegionSchema.nullable(),
  /** 覚えた見本（古い順） */
  references: z.array(carReferenceSchema),
  lastCheck: carCheckSchema.nullable(),
  /** api が使っているモデルの名前（入っていなければ null） */
  modelName: z.string().nullable(),
});
export const carWatchResponseSchema = z.object({ watch: carWatchSchema });

/**
 * `PUT /api/car/watch`（管理者だけ）の本文。カメラか範囲が変わると、見本は全部消え、様子は `unknown` に戻る
 * （見本は、そのカメラの、その範囲の絵なので）。断る時: 422 `car_camera_not_found`。
 */
export const updateCarWatchRequestSchema = z.object({
  cameraId: z.uuid().nullable(),
  region: carRegionSchema.nullable(),
});

/**
 * `POST /api/car/references`（管理者だけ）の本文。いまのカメラの絵を、その種類の見本として覚える。
 * 断る時: 409 `car_camera_not_chosen`・`car_reference_limit`、502・503 `car_camera_unavailable`、503 `vision_unavailable`。
 */
export const createCarReferenceRequestSchema = z.object({ label: carLabelSchema });
export const carReferenceResponseSchema = z.object({ reference: carReferenceSchema });

/** `POST /api/car/check`（管理者だけ）の答え。いま確かめた結果。 */
export const carCheckResponseSchema = z.object({ check: carCheckSchema });

export type CarState = z.infer<typeof carStateSchema>;
export type CarLabel = z.infer<typeof carLabelSchema>;
export type CarRegion = z.infer<typeof carRegionSchema>;
export type Car = z.infer<typeof carSchema>;
export type CarResponse = z.infer<typeof carResponseSchema>;
export type CarReference = z.infer<typeof carReferenceSchema>;
export type CarCheck = z.infer<typeof carCheckSchema>;
export type CarWatch = z.infer<typeof carWatchSchema>;
export type CarWatchResponse = z.infer<typeof carWatchResponseSchema>;
export type UpdateCarWatchRequest = z.infer<typeof updateCarWatchRequestSchema>;
export type CreateCarReferenceRequest = z.infer<typeof createCarReferenceRequestSchema>;
export type CarReferenceResponse = z.infer<typeof carReferenceResponseSchema>;
export type CarCheckResponse = z.infer<typeof carCheckResponseSchema>;
