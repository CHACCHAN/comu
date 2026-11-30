// 部屋の一覧と、管理者による追加・改名・削除・画像の入れ替え。読み書きするのは rooms と room_images のテーブルだけ。
// 「名前が重なる」「端末が残っている」は先に調べず、DB の制約が断った時のエラーで知る。
import type { Room, RoomListResponse, RoomResponse } from "@comu/shared";
import { ROOM_IMAGE_MAX_BYTES, saveRoomRequestSchema } from "@comu/shared";
import { Hono } from "hono";
import { z } from "zod";
import { db, prismaErrorCode } from "../../platform/db";
import { events } from "../../platform/events";
import { jsonError, validate } from "../../platform/http";
import { type AppEnv, requireAdmin, requirePrincipal } from "../../platform/principal";
import { fileResponse, imageTypeOf, uploadLimit } from "../../platform/upload";

const idParam = validate("param", z.object({ id: z.uuid() }));
const saveBody = validate("json", saveRoomRequestSchema);
const imageQuery = validate("query", z.object({ v: z.string().max(40).optional() }));

/** 一覧に要る分だけ読む（画像は、中身を読まず、版だけ）。 */
const withImageVersion = { image: { select: { updatedAt: true } } } as const;

// Prisma のエラーコード。driver adapter（@prisma/adapter-pg）でも、このコードで届く（routes.test.ts が確かめる）
const UNIQUE_VIOLATION = "P2002";
const FOREIGN_KEY_VIOLATION = "P2003";
const RECORD_NOT_FOUND = "P2025";

/** 全部の部屋（名前の順）。ほかのモジュールへは、app.ts がこれを渡す。 */
export async function listRooms(): Promise<Room[]> {
  const rows = await db.room.findMany({ orderBy: { name: "asc" }, include: withImageVersion });
  return rows.map(toRoom);
}

export const roomRoutes = new Hono<AppEnv>()
  .get("/", requirePrincipal, async (c) => {
    return c.json({ rooms: await listRooms() } satisfies RoomListResponse);
  })
  .post("/", requireAdmin, saveBody, async (c) => {
    const { name } = c.req.valid("json");
    try {
      const row = await db.room.create({ data: { name } });
      await events.emit("rooms.changed", {});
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
      const row = await db.room.update({
        where: { id },
        data: { name },
        include: withImageVersion,
      });
      await events.emit("rooms.changed", {});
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
      await events.emit("rooms.changed", {});
      return c.body(null, 204);
    } catch (error) {
      const code = prismaErrorCode(error);
      if (code === RECORD_NOT_FOUND) return notFound(c);
      // devices.roomId・cameras.roomId の外部キー（onDelete: Restrict）が断った = 端末かカメラがまだ属している
      if (code === FOREIGN_KEY_VIOLATION) {
        return jsonError(c, 409, "room_in_use", "端末かカメラが残っている部屋は消せない");
      }
      throw error;
    }
  })
  // 部屋の画像。画面は、一覧の `imageVersion` を `v` に付けて取る（版が合っていれば、ブラウザが長く覚える）
  .get("/:id/image", requirePrincipal, idParam, imageQuery, async (c) => {
    const { id } = c.req.valid("param");
    const image = await db.roomImage.findUnique({ where: { roomId: id } });
    if (image === null) {
      return jsonError(c, 404, "room_image_not_found", "その部屋に、画像は無い");
    }
    return fileResponse(c, image, c.req.valid("query").v === imageVersion(image));
  })
  // 本文は、画像そのもの（PNG・JPEG・WebP）。前の画像があれば入れ替える
  .put("/:id/image", requireAdmin, idParam, uploadLimit(ROOM_IMAGE_MAX_BYTES), async (c) => {
    const { id } = c.req.valid("param");
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    const contentType = imageTypeOf(bytes);
    if (contentType === null) {
      return jsonError(c, 415, "unsupported_image", "PNG・JPEG・WebP の画像ではない");
    }
    const room = await db.room.findUnique({ where: { id } });
    if (room === null) return notFound(c);
    try {
      const image = await db.roomImage.upsert({
        where: { roomId: id },
        create: { roomId: id, contentType, bytes },
        update: { contentType, bytes },
        select: { updatedAt: true },
      });
      await events.emit("rooms.changed", {});
      return c.json({ room: toRoom({ ...room, image }) } satisfies RoomResponse, 200);
    } catch (error) {
      // 確かめた後、入れる前に、部屋が消された
      if (prismaErrorCode(error) === FOREIGN_KEY_VIOLATION) return notFound(c);
      throw error;
    }
  })
  // 画像を外す（名前から選んだ絵に戻る）。もう無くても、失敗にしない
  .delete("/:id/image", requireAdmin, idParam, async (c) => {
    const { id } = c.req.valid("param");
    if ((await db.room.findUnique({ where: { id }, select: { id: true } })) === null) {
      return notFound(c);
    }
    const { count } = await db.roomImage.deleteMany({ where: { roomId: id } });
    if (count > 0) await events.emit("rooms.changed", {});
    return c.body(null, 204);
  });

/** 画像の版。入れ替えるたびに変わる。 */
function imageVersion(image: { updatedAt: Date }): string {
  return image.updatedAt.getTime().toString(36);
}

function toRoom(row: {
  id: string;
  name: string;
  createdAt: Date;
  image?: { updatedAt: Date } | null;
}): Room {
  return {
    id: row.id,
    name: row.name,
    imageVersion: row.image ? imageVersion(row.image) : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function notFound(c: Parameters<typeof jsonError>[0]) {
  return jsonError(c, 404, "room_not_found", "その部屋は無い");
}

function nameTaken(c: Parameters<typeof jsonError>[0]) {
  return jsonError(c, 409, "room_name_taken", "同じ名前の部屋がもうある");
}
