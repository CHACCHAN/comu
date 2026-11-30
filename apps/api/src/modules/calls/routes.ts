// 通話のルート（`/api/calls` の下）。中身は service.ts。
import {
  type CallResponse,
  type CurrentCallResponse,
  dismissMissedCallsRequestSchema,
  type JoinCallResponse,
  type MissedCallsResponse,
  type OngoingCallsResponse,
  startCallRequestSchema,
} from "@comu/shared";
import { Hono } from "hono";
import { z } from "zod";
import { jsonError, validate } from "../../platform/http";
import { type AppEnv, requirePrincipal } from "../../platform/principal";
import type { LiveKit } from "./livekit";
import type { CallService } from "./service";

const idParam = validate("param", z.object({ id: z.uuid() }));

/** LiveKit が「部屋からいなくなった」と知らせる webhook。入る前に切れた時は `participant_connection_aborted` で来る。 */
const GONE_EVENTS = new Set(["participant_left", "participant_connection_aborted"]);

type ErrorContext = Parameters<typeof jsonError>[0];

export function createCallRoutes(service: CallService, livekit: LiveKit) {
  return (
    new Hono<AppEnv>()
      // LiveKit からの知らせ。送り主（principal）は見ず、LiveKit の署名で確かめる。
      // 開発の LiveKit は、開発・e2e・試験の全部の部屋の知らせを送ってくるので、知らない部屋のものは黙って捨てる
      .post("/livekit/webhook", async (c) => {
        const event = await livekit.readWebhook(await c.req.text(), c.req.header("authorization"));
        if (event === null) {
          return jsonError(c, 401, "invalid_signature", "LiveKit の署名が無いか、違う");
        }
        if (GONE_EVENTS.has(event.event) && event.roomName !== null && event.identity !== null) {
          await service.participantGone(event.roomName, event.identity);
        }
        return c.json({ ok: true }, 200);
      })
      .get("/current", requirePrincipal, async (c) => {
        const call = await service.current(c.get("principal"));
        return c.json({ call } satisfies CurrentCallResponse, 200);
      })
      // 家の中で、いま続いている通話（誰が、どことつないでいるか）。ログインした人と、登録済みの端末が読める
      .get("/ongoing", requirePrincipal, async (c) => {
        return c.json({ calls: await service.ongoing() } satisfies OngoingCallsResponse, 200);
      })
      // 自分（この端末・この人）への不在着信
      .get("/missed", requirePrincipal, async (c) => {
        const calls = await service.missed(c.get("principal"));
        return c.json({ calls } satisfies MissedCallsResponse, 200);
      })
      .post(
        "/missed/dismiss",
        requirePrincipal,
        validate("json", dismissMissedCallsRequestSchema),
        async (c) => {
          const { until } = c.req.valid("json");
          await service.dismissMissed(c.get("principal"), new Date(until));
          return c.body(null, 204);
        },
      )
      .post("/", requirePrincipal, validate("json", startCallRequestSchema), async (c) => {
        const result = await service.start(c.get("principal"), c.req.valid("json"));
        if (result.ok) {
          const { call, media } = result;
          return c.json({ call, media } satisfies JoinCallResponse, 201);
        }
        switch (result.error) {
          case "target_not_found":
            return jsonError(c, 404, "target_not_found", "その宛先は無い");
          case "already_in_call":
            return jsonError(c, 409, "already_in_call", "もう通話の中にいる");
          case "nobody_reachable":
            return jsonError(c, 409, "nobody_reachable", "つながる相手がいない");
          case "media_unavailable":
            return jsonError(c, 503, "media_unavailable", "LiveKit の部屋を用意できない");
        }
      })
      .post("/:id/answer", requirePrincipal, idParam, async (c) => {
        const result = await service.answer(c.req.valid("param").id, c.get("principal"));
        if (!result.ok) return answerError(c, result.error);
        const { call, media } = result;
        return c.json({ call, media } satisfies JoinCallResponse, 200);
      })
      .post("/:id/join", requirePrincipal, idParam, async (c) => {
        const result = await service.join(c.req.valid("param").id, c.get("principal"));
        if (result.ok) {
          const { call, media } = result;
          return c.json({ call, media } satisfies JoinCallResponse, 200);
        }
        switch (result.error) {
          case "call_not_found":
            return notFound(c);
          case "call_ended":
            return jsonError(c, 409, "call_ended", "その通話は、もう終わった");
          case "not_joinable":
            return jsonError(c, 409, "not_joinable", "その通話には、途中から入れない");
          case "already_in_call":
            return jsonError(c, 409, "already_in_call", "もう通話の中にいる");
        }
      })
      .post("/:id/decline", requirePrincipal, idParam, async (c) => {
        const result = await service.decline(c.req.valid("param").id, c.get("principal"));
        if (!result.ok) return answerError(c, result.error);
        return c.json({ call: result.call } satisfies CallResponse, 200);
      })
      .post("/:id/leave", requirePrincipal, idParam, async (c) => {
        const result = await service.leave(c.req.valid("param").id, c.get("principal"));
        if (!result.ok) return notFound(c);
        return c.json({ call: result.call } satisfies CallResponse, 200);
      })
  );
}

function answerError(c: ErrorContext, error: "call_not_found" | "call_ended" | "not_ringing") {
  switch (error) {
    case "call_not_found":
      return notFound(c);
    case "call_ended":
      return jsonError(c, 409, "call_ended", "その通話は、もう終わった");
    case "not_ringing":
      return jsonError(c, 409, "not_ringing", "呼び出されていない");
  }
}

function notFound(c: ErrorContext) {
  return jsonError(c, 404, "call_not_found", "その通話は無い");
}
