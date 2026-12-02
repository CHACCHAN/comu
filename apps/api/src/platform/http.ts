import type { ErrorResponse } from "@comu/shared";
import { zValidator } from "@hono/zod-validator";
import type { Context, ValidationTargets } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { z } from "zod";

/** 失敗の返事。形は全部の api で同じ（`@comu/shared` の `errorResponseSchema`）。 */
export function jsonError<Status extends ContentfulStatusCode>(
  c: Context,
  status: Status,
  code: string,
  message: string,
) {
  return c.json({ error: { code, message } } satisfies ErrorResponse, status);
}

/**
 * この頼みは、返事までに時間がかかる（外の物を待つ）。`seconds` 秒までは、何も流れなくても、切らせない。
 * Bun のサーバーは、何も流れない頼みを 10 秒で切る（`idleTimeout`）。ここで、その頼みだけ、長くする（上限は 255 秒）。
 * サーバーを通さない時（試験の `app.request`）は、何もしない。
 */
export function allowSlowReply(c: Context, seconds: number): void {
  // Bun は、`fetch(request, server)` で呼ぶ。Hono は、2 つ目を `c.env` に入れる
  const server = c.env as { timeout?: (request: Request, seconds: number) => void } | undefined;
  if (typeof server?.timeout === "function") server.timeout(c.req.raw, Math.min(seconds, 255));
}

/** リクエストを Zod のスキーマで確かめる。合わなければ 400 `invalid_request`。 */
export function validate<Target extends keyof ValidationTargets, Schema extends z.ZodType>(
  target: Target,
  schema: Schema,
) {
  return zValidator(target, schema, (result, c) => {
    if (!result.success) {
      return jsonError(c, 400, "invalid_request", z.prettifyError(result.error));
    }
  });
}
