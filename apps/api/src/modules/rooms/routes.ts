// 部屋の一覧と、管理者による追加・改名・削除。読み書きするのは rooms テーブルだけ。
// 「名前が重なる」「端末が残っている」は先に調べず、DB の制約が断った時のエラーで知る。
import type { Room, RoomListResponse, RoomResponse } from "@comu/shared";
import { saveRoomRequestSchema } from "@comu/shared";
import { Hono } from "hono";
import { z } from "zod";
import { db, prismaErrorCode } from "../../platform/db";
import { jsonError, validate } from "../../platform/http";
import { type AppEnv, requireAdmin, requirePrincipal } from "../../platform/principal";

const idParam = validate("param", z.object({ id: z.uuid() }));
const saveBody = validate("json", saveRoomRequestSchema);

// Prisma のエラーコード。driver adapter（@prisma/adapter-pg）でも、このコードで届く（routes.test.ts が確かめる）
const UNIQUE_VIOLATION = "P2002";
const FOREIGN_KEY_VIOLATION = "P2003";
const RECORD_NOT_FOUND = "P2025";

export const roomRoutes = new Hono<AppEnv>()
  .get("/", requirePrincipal, async (c) => {
    const rows = await db.room.findMany({ orderBy: { name: "asc" } });
    return c.json({ rooms: rows.map(toRoom) } satisfies RoomListResponse);
  })
  .post("/", requireAdmin, saveBody, async (c) => {
    const { name } = c.req.valid("json");
    try {
      const row = await db.room.create({ data: { name } });
      return c.json({ room: toRoom(row) } satisfies RoomResponse, 201);
    } catch (error) {
      if (prismaErrorCode(error) === UNIQUE_VIOLATION) return nameTaken(c);
      throw error;
    }
  })
  .patch("/:id", requireAdmin, idParam, saveBody, async (c) => {
    const { id } = c.req.valid("param");
    const { name } = c.req.valid("json");
    try {
      const row = await db.room.update({ where: { id }, data: { name } });
      return c.json({ room: toRoom(row) } satisfies RoomResponse, 200);
    } catch (error) {
      const code = prismaErrorCode(error);
      if (code === RECORD_NOT_FOUND) return notFound(c);
      if (code === UNIQUE_VIOLATION) return nameTaken(c);
      throw error;
    }
  })
  .delete("/:id", requireAdmin, idParam, async (c) => {
    const { id } = c.req.valid("param");
    try {
      await db.room.delete({ where: { id } });
      return c.body(null, 204);
    } catch (error) {
      const code = prismaErrorCode(error);
      if (code === RECORD_NOT_FOUND) return notFound(c);
      // devices.roomId の外部キー（onDelete: Restrict）が断った = 端末がまだ属している
      if (code === FOREIGN_KEY_VIOLATION) {
        return jsonError(c, 409, "room_in_use", "端末が残っている部屋は消せない");
      }
      throw error;
    }
  });

function toRoom(row: { id: string; name: string; createdAt: Date }): Room {
  return { id: row.id, name: row.name, createdAt: row.createdAt.toISOString() };
}

function notFound(c: Parameters<typeof jsonError>[0]) {
  return jsonError(c, 404, "room_not_found", "その部屋は無い");
}

function nameTaken(c: Parameters<typeof jsonError>[0]) {
  return jsonError(c, 409, "room_name_taken", "同じ名前の部屋がもうある");
}
