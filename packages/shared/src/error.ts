import { z } from "zod";

/** 失敗した時の返事（4xx・5xx）。画面は `code` で出し分ける。`message` は開発者向け。 */
export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

export type ErrorResponse = z.infer<typeof errorResponseSchema>;
