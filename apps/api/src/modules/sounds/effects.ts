// サウンドパネルの効果音。一覧・入れる・外す（管理者）と、部屋のタブレットで鳴らす（ログインした人と、タブレット）。
// 読み書きするのは sound_effects テーブルだけ。初めから入っている効果音（BUILT_IN_SOUND_EFFECT_IDS）は、画面がその場で作るので、行は無い。
import {
  addSoundEffectQuerySchema,
  BUILT_IN_SOUND_EFFECT_IDS,
  BUILT_IN_SOUND_EFFECT_NAMES,
  type PlaySoundEffectResponse,
  playSoundEffectRequestSchema,
  SOUND_EFFECT_MAX_COUNT,
  SOUND_MAX_BYTES,
  type SoundEffect,
  type SoundEffectListResponse,
  type SoundEffectResponse,
  type SoundEffectSender,
  soundEffectIdSchema,
} from "@comu/shared";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../../platform/db";
import { events } from "../../platform/events";
import { jsonError, validate } from "../../platform/http";
import { type AppEnv, requireAdmin, requirePrincipal } from "../../platform/principal";
import { audioTypeOf, fileResponse, uploadLimit } from "../../platform/upload";
import type { SoundPorts } from "./ports";

const BUILT_IN: SoundEffect[] = BUILT_IN_SOUND_EFFECT_IDS.map((id) => ({
  kind: "built-in",
  id,
  name: BUILT_IN_SOUND_EFFECT_NAMES[id],
}));

const fileParam = validate("param", z.object({ id: z.uuid() }));
const effectParam = validate("param", z.object({ id: soundEffectIdSchema }));
const fileQuery = validate("query", z.object({ v: z.string().max(40).optional() }));

/** 効果音の版。入れ直すたびに変わる。 */
function versionOf(row: { updatedAt: Date }): string {
  return row.updatedAt.getTime().toString(36);
}

function toEffect(row: { id: string; name: string; updatedAt: Date }): SoundEffect {
  return { kind: "file", id: row.id, name: row.name, version: versionOf(row) };
}

const LIST_FIELDS = { id: true, name: true, updatedAt: true } as const;

/** 効果音を探す。初めから入っている物は名前の id、入れた物は uuid。無ければ null。 */
async function findEffect(id: string): Promise<SoundEffect | null> {
  const builtIn = BUILT_IN.find((effect) => effect.id === id);
  if (builtIn !== undefined) return builtIn;
  const row = await db.soundEffect.findUnique({ where: { id }, select: LIST_FIELDS });
  return row === null ? null : toEffect(row);
}

export function createSoundEffects(ports: SoundPorts) {
  return (
    new Hono<AppEnv>()
      // 一覧。初めから入っている物が先、入れた物は入れた順（中身は読まず、版だけ）
      .get("/", requirePrincipal, async (c) => {
        const rows = await db.soundEffect.findMany({
          select: LIST_FIELDS,
          orderBy: { createdAt: "asc" },
        });
        const effects = [...BUILT_IN, ...rows.map(toEffect)];
        return c.json({ effects } satisfies SoundEffectListResponse);
      })
      // 入れた効果音の中身。画面は、一覧の `version` を `v` に付けて取る
      .get("/:id/file", requirePrincipal, fileParam, fileQuery, async (c) => {
        const { id } = c.req.valid("param");
        const row = await db.soundEffect.findUnique({ where: { id } });
        if (row === null) return jsonError(c, 404, "sound_effect_not_found", "その効果音は無い");
        return fileResponse(c, row, c.req.valid("query").v === versionOf(row));
      })
      // 入れる。本文は、音そのもの（MP3・WAV・Ogg・M4A）。名前は問いで渡す
      .post(
        "/",
        requireAdmin,
        validate("query", addSoundEffectQuerySchema),
        uploadLimit(SOUND_MAX_BYTES),
        async (c) => {
          const { name } = c.req.valid("query");
          const bytes = new Uint8Array(await c.req.arrayBuffer());
          const contentType = audioTypeOf(bytes);
          if (contentType === null) {
            return jsonError(c, 415, "unsupported_sound", "MP3・WAV・Ogg・M4A の音ではない");
          }
          if ((await db.soundEffect.count()) >= SOUND_EFFECT_MAX_COUNT) {
            return jsonError(
              c,
              409,
              "too_many_sound_effects",
              `効果音は ${SOUND_EFFECT_MAX_COUNT} 個まで`,
            );
          }
          const row = await db.soundEffect.create({
            data: { name, contentType, bytes },
            select: LIST_FIELDS,
          });
          await events.emit("sounds.changed", {});
          return c.json({ effect: toEffect(row) } satisfies SoundEffectResponse, 201);
        },
      )
      // 外す。もう無くても、失敗にしない（初めから入っている物は、外せない）
      .delete("/:id", requireAdmin, fileParam, async (c) => {
        const { id } = c.req.valid("param");
        const { count } = await db.soundEffect.deleteMany({ where: { id } });
        if (count > 0) await events.emit("sounds.changed", {});
        return c.body(null, 204);
      })
      // 鳴らす。その部屋の（か、選んだ 1 台の）、いまつながっているタブレット（鳴らした端末のほか）に、合図を送る
      .post(
        "/:id/play",
        requirePrincipal,
        effectParam,
        validate("json", playSoundEffectRequestSchema),
        async (c) => {
          const principal = c.get("principal");
          if (principal === null) return jsonError(c, 401, "unauthenticated", "ログインが要る");
          const effect = await findEffect(c.req.valid("param").id);
          if (effect === null)
            return jsonError(c, 404, "sound_effect_not_found", "その効果音は無い");
          const target = c.req.valid("json");
          const [targets, online] = await Promise.all([
            "roomId" in target
              ? ports.roomDeviceIds(target.roomId)
              : ports
                  .deviceExists(target.deviceId)
                  .then((exists) => (exists ? [target.deviceId] : null)),
            ports.onlineDeviceIds(),
          ]);
          if (targets === null) {
            return "roomId" in target
              ? jsonError(c, 404, "room_not_found", "その部屋は無い")
              : jsonError(c, 404, "device_not_found", "その端末は無い");
          }
          const self = principal.kind === "device" ? principal.deviceId : null;
          const deviceIds = targets.filter((id) => id !== self && online.includes(id));
          if (deviceIds.length === 0) {
            return jsonError(c, 409, "nobody_reachable", "鳴らせるタブレットがつながっていない");
          }
          const from: SoundEffectSender = { kind: principal.kind, name: principal.name };
          await ports.notify({ deviceIds, userIds: [] }, { type: "soundEffect", effect, from });
          return c.json({ played: deviceIds.length } satisfies PlaySoundEffectResponse);
        },
      )
  );
}
