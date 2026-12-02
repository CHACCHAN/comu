import { z } from "zod";
import { homeAssistantStatusSchema } from "./cameras";

// 部屋に置いた照明とスイッチ。照明とスイッチそのものは Home Assistant（HA）にあり、comu の管理者は、HA にある
// `light.*`・`switch.*` のエンティティを選んで、部屋に置く。点ける・消すは、api が HA に頼む（画面は、HA に触らない）。

/** 置ける物の種類（HA のドメイン）。 */
export const SWITCH_KINDS = ["light", "switch"] as const;
export const switchKindSchema = z.enum(SWITCH_KINDS);

export const switchNameSchema = z.string().trim().min(1).max(40);

/** HA の照明かスイッチのエンティティ（`light.living_room`・`switch.fan` など）。 */
export const switchEntityIdSchema = z
  .string()
  .max(255)
  .regex(/^(light|switch)\.[a-z0-9_]+$/);

/** エンティティの種類（ドメイン）。 */
export function switchKindOf(entityId: string): z.infer<typeof switchKindSchema> {
  return entityId.startsWith("light.") ? "light" : "switch";
}

export const switchSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  roomId: z.uuid(),
  entityId: z.string(),
  kind: switchKindSchema,
  /** いま操作できるか（api が HA につながっていて、HA がその物を「使える」と言っている） */
  available: z.boolean(),
  /** 点いているか。操作できない時は false */
  on: z.boolean(),
  /**
   * 操作できない訳（操作できる時は null）。画面が、押せない訳を言葉で言うため。
   * `home_assistant`＝api が HA につながっていない、`entity`＝HA が、その物を使えないと言っている（HA に無い時も）
   */
  unavailableReason: z.enum(["home_assistant", "entity"]).nullable(),
  createdAt: z.iso.datetime(),
});

/** `POST /api/switches` の本文。エンティティは、いま HA にある物だけ。1 つの物は、1 つの部屋にだけ置ける。 */
export const createSwitchRequestSchema = z.object({
  name: switchNameSchema,
  roomId: z.uuid(),
  entityId: switchEntityIdSchema,
});

/** `PATCH /api/switches/:id` の本文。変えるものだけを入れる（どれか 1 つは要る）。 */
export const updateSwitchRequestSchema = z
  .object({
    name: switchNameSchema.optional(),
    roomId: z.uuid().optional(),
  })
  .refine((v) => Object.values(v).some((value) => value !== undefined), {
    message: "変えるものが、どれか 1 つは要る",
  });

/**
 * `POST /api/switches/:id/state` の本文。点ける（true）・消す（false）。部屋を見られる人と端末の全部が操作できる。
 * HA が受け取るのを待ってから、いまの様子を返す。断る時: 404 `switch_not_found`、422 `switch_not_in_home_assistant`、
 * 502 `switch_failed`、503 `home_assistant_unavailable`。
 */
export const switchStateRequestSchema = z.object({ on: z.boolean() });

export const switchListResponseSchema = z.object({ switches: z.array(switchSchema) });
export const switchResponseSchema = z.object({ switch: switchSchema });

/** HA にある照明かスイッチ（管理者が、部屋に置く物を選ぶ一覧）。もう置いてあれば `switchId`。 */
export const switchSourceSchema = z.object({
  entityId: z.string(),
  name: z.string(),
  kind: switchKindSchema,
  available: z.boolean(),
  switchId: z.uuid().nullable(),
});

/** `GET /api/switches/sources`（管理者だけ）の答え。 */
export const switchSourcesResponseSchema = z.object({
  status: homeAssistantStatusSchema,
  sources: z.array(switchSourceSchema),
});

export type SwitchKind = z.infer<typeof switchKindSchema>;
export type SwitchUnavailableReason = NonNullable<
  z.infer<typeof switchSchema>["unavailableReason"]
>;
export type Switch = z.infer<typeof switchSchema>;
export type CreateSwitchRequest = z.infer<typeof createSwitchRequestSchema>;
export type UpdateSwitchRequest = z.infer<typeof updateSwitchRequestSchema>;
export type SwitchStateRequest = z.infer<typeof switchStateRequestSchema>;
export type SwitchListResponse = z.infer<typeof switchListResponseSchema>;
export type SwitchResponse = z.infer<typeof switchResponseSchema>;
export type SwitchSource = z.infer<typeof switchSourceSchema>;
export type SwitchSourcesResponse = z.infer<typeof switchSourcesResponseSchema>;
