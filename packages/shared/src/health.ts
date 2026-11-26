import { z } from "zod";

/** `GET /api/health` の返事。`checks` は、api が頼っているものに届くかどうか。 */
export const healthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  checks: z.object({
    db: z.boolean(),
    redis: z.boolean(),
  }),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
