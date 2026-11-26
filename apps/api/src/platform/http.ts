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
