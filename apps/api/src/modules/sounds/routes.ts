// 家の音（呼び出し音など）を、管理者がファイルを入れて差し替える。読み書きするのは sounds テーブルだけ。
// 行の無い所は、画面が、初めから入っている音を鳴らす（ここには、初めの音は置かない）。
import type { Sound, SoundListResponse, SoundResponse } from "@comu/shared";
import { SOUND_MAX_BYTES, soundSlotSchema } from "@comu/shared";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../../platform/db";
import { events } from "../../platform/events";
import { jsonError, validate } from "../../platform/http";
import { type AppEnv, requireAdmin, requirePrincipal } from "../../platform/principal";
import { audioTypeOf, fileResponse, uploadLimit } from "../../platform/upload";

const slotParam = validate("param", z.object({ slot: soundSlotSchema }));
const fileQuery = validate("query", z.object({ v: z.string().max(40).optional() }));

export const soundRoutes = new Hono<AppEnv>()
  // 管理者が音を入れた所の一覧（中身は読まず、版だけ）
  .get("/", requirePrincipal, async (c) => {
    const rows = await db.sound.findMany({
      select: { slot: true, updatedAt: true },
      orderBy: { slot: "asc" },
    });
    // 前の版で使っていた所の行が残っていても、いま無い所は出さない
    const sounds = rows.flatMap((row) => {
      const slot = soundSlotSchema.safeParse(row.slot);
      return slot.success ? [{ slot: slot.data, version: versionOf(row) }] : [];
    });
    return c.json({ sounds } satisfies SoundListResponse);
  })
  // 音の中身。画面は、一覧の `version` を `v` に付けて取る（版が合っていれば、ブラウザが長く覚える）
  .get("/:slot/file", requirePrincipal, slotParam, fileQuery, async (c) => {
    const { slot } = c.req.valid("param");
    const sound = await db.sound.findUnique({ where: { slot } });
    if (sound === null) {
      return jsonError(c, 404, "sound_not_found", "その所に、入れた音は無い（初めからの音が鳴る）");
    }
    return fileResponse(c, sound, c.req.valid("query").v === versionOf(sound));
  })
  // 本文は、音そのもの（MP3・WAV・Ogg・M4A）。前の音があれば入れ替える
  .put("/:slot", requireAdmin, slotParam, uploadLimit(SOUND_MAX_BYTES), async (c) => {
    const { slot } = c.req.valid("param");
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    const contentType = audioTypeOf(bytes);
    if (contentType === null) {
      return jsonError(c, 415, "unsupported_sound", "MP3・WAV・Ogg・M4A の音ではない");
    }
    const row = await db.sound.upsert({
      where: { slot },
      create: { slot, contentType, bytes },
      update: { contentType, bytes },
      select: { updatedAt: true },
    });
    await events.emit("sounds.changed", {});
    const sound: Sound = { slot, version: versionOf(row) };
    return c.json({ sound } satisfies SoundResponse, 200);
  })
  // 初めからの音に戻す。もう無くても、失敗にしない
  .delete("/:slot", requireAdmin, slotParam, async (c) => {
    const { slot } = c.req.valid("param");
    const { count } = await db.sound.deleteMany({ where: { slot } });
    if (count > 0) await events.emit("sounds.changed", {});
    return c.body(null, 204);
  });

/** 音の版。入れ替えるたびに変わる。 */
function versionOf(row: { updatedAt: Date }): string {
  return row.updatedAt.getTime().toString(36);
}
