// 端末の一覧と、管理者による変更・削除。読み書きするのは devices テーブルだけ。
// 「その部屋があるか」は rooms に聞かず、roomId の外部キーが断った時のエラーで知る。
import type { Device, DeviceListResponse, DeviceResponse } from "@comu/shared";
import { updateDeviceRequestSchema } from "@comu/shared";
import { Hono } from "hono";
import { z } from "zod";
import { db, prismaErrorCode } from "../../platform/db";
import { events } from "../../platform/events";
import { jsonError, validate } from "../../platform/http";
import { type AppEnv, requireAdmin, requirePrincipal } from "../../platform/principal";
import { FOREIGN_KEY_VIOLATION, RECORD_NOT_FOUND, toDevice } from "./device";

const idParam = validate("param", z.object({ id: z.uuid() }));

/** 全部の端末（作った順）。ほかのモジュールへは、app.ts がこれを渡す。 */
export async function listDevices(): Promise<Device[]> {
  const rows = await db.device.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  return rows.map(toDevice);
}

export const deviceRoutes = new Hono<AppEnv>()
  .get("/", requirePrincipal, async (c) => {
    return c.json({ devices: await listDevices() } satisfies DeviceListResponse, 200);
  })
  .patch("/:id", requireAdmin, idParam, validate("json", updateDeviceRequestSchema), async (c) => {
    const { id } = c.req.valid("param");
    // 本文に無いもの（undefined）は、変えない
    const data = c.req.valid("json");
    try {
      const row = await db.device.update({ where: { id }, data });
      await events.emit("devices.changed", {});
      return c.json({ device: toDevice(row) } satisfies DeviceResponse, 200);
    } catch (error) {
      const code = prismaErrorCode(error);
      if (code === RECORD_NOT_FOUND) return notFound(c);
      if (code === FOREIGN_KEY_VIOLATION) {
        return jsonError(c, 400, "room_not_found", "その部屋は無い");
      }
      throw error;
    }
  })
  // 行を消すと tokenHash も消えるので、その端末のトークンは以後通らない
  .delete("/:id", requireAdmin, idParam, async (c) => {
    const { id } = c.req.valid("param");
    try {
      await db.device.delete({ where: { id } });
      await events.emit("device.deleted", { deviceId: id });
      await events.emit("devices.changed", {});
      return c.body(null, 204);
    } catch (error) {
      if (prismaErrorCode(error) === RECORD_NOT_FOUND) return notFound(c);
      throw error;
    }
  });

function notFound(c: Parameters<typeof jsonError>[0]) {
  return jsonError(c, 404, "device_not_found", "その端末は無い");
}
