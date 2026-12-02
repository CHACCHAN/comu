// 合図の入口。切符をもらう（利用者か端末）→ その切符で WebSocket をつなぐ。
import { REALTIME_CLOSE, type RealtimeTicketResponse } from "@comu/shared";
import { Hono } from "hono";
import { upgradeWebSocket } from "hono/bun";
import { createMiddleware } from "hono/factory";
import { jsonError } from "../../platform/http";
import { type AppEnv, requirePrincipal } from "../../platform/principal";
import { defaultHub, type Hub, type HubConnection } from "./hub";
import { issueTicket, redeemTicket } from "./ticket";

/** WebSocket でない GET には、切符を使わせずに断る。 */
const requireUpgrade = createMiddleware(async (c, next) => {
  if (c.req.header("upgrade")?.toLowerCase() !== "websocket") {
    return jsonError(c, 426, "upgrade_required", "WebSocket でつなぐ");
  }
  await next();
});

/** ハブを決めてルートを作る（試験では、1 つのプロセスに何台分も立てる）。 */
export function createRealtimeRoutes(hub: Hub) {
  return (
    new Hono<AppEnv>()
      .post("/ticket", requirePrincipal, async (c) => {
        const { ticket, expiresAt } = await issueTicket(c.get("principal"));
        // 切符が入る返事は、途中で覚えさせない
        c.header("Cache-Control", "no-store");
        return c.json(
          { ticket, expiresAt: expiresAt.toISOString() } satisfies RealtimeTicketResponse,
          200,
        );
      })
      // 送り主は切符だけで決める（Cookie もヘッダも見ない。WebSocket の握手には、端末トークンのヘッダを付けられないため）。
      // 切符が駄目でも WebSocket にはして、それから閉じる。握手を断ると、ブラウザには理由（コード）が見えない。
      .get(
        "/ws",
        requireUpgrade,
        upgradeWebSocket(async (c) => {
          const principal = await redeemTicket(c.req.query("ticket"));
          if (!principal) {
            return { onOpen: (_event, ws) => ws.close(REALTIME_CLOSE.badTicket, "bad ticket") };
          }
          let connection: HubConnection | null = null;
          return {
            onOpen(_event, ws) {
              connection = hub.connect(principal, {
                send: (data) => ws.send(data),
                close: (code, reason) => ws.close(code, reason),
              });
            },
            onMessage(event) {
              connection?.message(event.data);
            },
            onClose() {
              connection?.closed();
            },
          };
        }),
      )
  );
}

export const realtimeRoutes = createRealtimeRoutes(defaultHub);
