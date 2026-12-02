// 照明とスイッチの一覧と、管理者による追加・変更・削除、点ける・消すの取り次ぎ。読み書きするのは switches テーブルだけ。
// 照明とスイッチそのものは Home Assistant（HA）にあり、HA とは ports で話す（中身は app.ts が渡す）。
// 「その部屋があるか」は rooms に聞かず、roomId の外部キーが断った時のエラーで知る（devices・cameras と同じ）。
import {
  createSwitchRequestSchema,
  type Switch,
  type SwitchListResponse,
  type SwitchResponse,
  type SwitchSourcesResponse,
  switchKindOf,
  switchStateRequestSchema,
  updateSwitchRequestSchema,
} from "@comu/shared";
import type { Context } from "hono";
import { Hono } from "hono";
import { z } from "zod";
import { db, prismaErrorCode } from "../../platform/db";
import { events } from "../../platform/events";
import { allowSlowReply, jsonError, validate } from "../../platform/http";
import { type AppEnv, requireAdmin, requirePrincipal } from "../../platform/principal";
import { SOURCE_ERROR_CODES, type SourceErrorCode, type SwitchPorts } from "./ports";

const FOREIGN_KEY_VIOLATION = "P2003";
const RECORD_NOT_FOUND = "P2025";
const UNIQUE_VIOLATION = "P2002";

/**
 * 点ける・消すの返事を待つ長さ（秒）。HA が答えるのを、homeassistant が 10 秒まで待つので、
 * Bun が、何も流れない頼みを 10 秒で切る前に、延ばしておく。
 */
const TURN_REPLY_SECONDS = 20;

/** HA が断った時の、画面に返す status。 */
const SOURCE_ERRORS = {
  home_assistant_unavailable: 503,
  switch_not_in_home_assistant: 422,
  switch_failed: 502,
} as const satisfies Record<SourceErrorCode, number>;

const idParam = validate("param", z.object({ id: z.uuid() }));

type SwitchRow = { id: string; name: string; roomId: string; entityId: string; createdAt: Date };

class SourceError extends Error {
  constructor(
    readonly code: SourceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "SourceError";
  }
}

/** ports が断った訳（`code` を持つ Error）を、SourceError に直す。知らない物は null。 */
function asSourceError(error: unknown): SourceError | null {
  if (error instanceof SourceError) return error;
  if (!(error instanceof Error) || !("code" in error)) return null;
  const code = (error as { code: unknown }).code;
  return SOURCE_ERROR_CODES.includes(code as SourceErrorCode)
    ? new SourceError(code as SourceErrorCode, error.message)
    : null;
}

export type SwitchesOptions = SwitchPorts;

/** 照明とスイッチの api（`/api/switches`）。 */
export function createSwitches(options: SwitchesOptions) {
  const { homeAssistant } = options;

  /** HA を見るのをやめる関数（見ていない間は null） */
  let stopWatching: (() => void) | null = null;

  /** HA のつながりか、照明とスイッチ（点いているか）が変わったら、画面に取り直してもらう */
  function watch() {
    if (stopWatching !== null) return;
    stopWatching = homeAssistant.onChange(() => {
      void events.emit("switches.changed", {}).catch(() => {});
    });
  }
  watch();

  function toSwitch(row: SwitchRow): Switch {
    const connected = homeAssistant.status === "connected";
    const source = homeAssistant.switches().find((item) => item.entityId === row.entityId);
    const available = connected && source?.available === true;
    return {
      id: row.id,
      name: row.name,
      roomId: row.roomId,
      entityId: row.entityId,
      kind: switchKindOf(row.entityId),
      available,
      on: available && source?.on === true,
      unavailableReason: available ? null : connected ? "entity" : "home_assistant",
      createdAt: row.createdAt.toISOString(),
    };
  }

  /** 部屋に置く前に、HA にその物があるかを確かめる。 */
  function requireSource(entityId: string) {
    if (homeAssistant.status !== "connected") {
      throw new SourceError("home_assistant_unavailable", "HA につながっていない");
    }
    if (!homeAssistant.switches().some((item) => item.entityId === entityId)) {
      throw new SourceError("switch_not_in_home_assistant", "HA に、その照明・スイッチが無い");
    }
  }

  const routes = new Hono<AppEnv>()
    .get("/", requirePrincipal, async (c) => {
      const rows = await db.switch.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
      return c.json({ switches: rows.map(toSwitch) } satisfies SwitchListResponse, 200);
    })
    // HA にある照明とスイッチ（管理者が、部屋に置く物を選ぶ一覧）。もう置いてある物には、その id が付く
    .get("/sources", requireAdmin, async (c) => {
      const placed = new Map(
        (await db.switch.findMany({ select: { id: true, entityId: true } })).map((row) => [
          row.entityId,
          row.id,
        ]),
      );
      const sources = homeAssistant.switches().map((item) => ({
        entityId: item.entityId,
        name: item.name,
        kind: switchKindOf(item.entityId),
        available: item.available,
        switchId: placed.get(item.entityId) ?? null,
      }));
      return c.json({ status: homeAssistant.status, sources } satisfies SwitchSourcesResponse, 200);
    })
    .post("/", requireAdmin, validate("json", createSwitchRequestSchema), async (c) => {
      const body = c.req.valid("json");
      try {
        requireSource(body.entityId);
        const row = await db.switch.create({ data: body });
        await events.emit("switches.changed", {});
        return c.json({ switch: toSwitch(row) } satisfies SwitchResponse, 201);
      } catch (error) {
        return failure(c, error);
      }
    })
    // 名前と部屋だけを変える（置く物そのものを替える時は、消して足す）。HA には聞かない
    .patch(
      "/:id",
      requireAdmin,
      idParam,
      validate("json", updateSwitchRequestSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        try {
          const row = await db.switch.update({ where: { id }, data: c.req.valid("json") });
          await events.emit("switches.changed", {});
          return c.json({ switch: toSwitch(row) } satisfies SwitchResponse, 200);
        } catch (error) {
          return failure(c, error);
        }
      },
    )
    .delete("/:id", requireAdmin, idParam, async (c) => {
      const { id } = c.req.valid("param");
      try {
        await db.switch.delete({ where: { id } });
      } catch (error) {
        return failure(c, error);
      }
      await events.emit("switches.changed", {});
      return c.body(null, 204);
    })
    // 点ける・消す。部屋を見られる人と端末の全部が操作できる。HA が受け取るのを待ってから、いまの様子を返す
    // （HA の様子が変わると、`switches.changed` が、ほかの画面にも届く）
    .post(
      "/:id/state",
      requirePrincipal,
      idParam,
      validate("json", switchStateRequestSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const row = await db.switch.findUnique({ where: { id } });
        if (row === null) return notFound(c);
        allowSlowReply(c, TURN_REPLY_SECONDS);
        try {
          await homeAssistant.turn(row.entityId, c.req.valid("json").on);
        } catch (error) {
          return failure(c, error);
        }
        return c.json({ switch: toSwitch(row) } satisfies SwitchResponse, 200);
      },
    );

  return {
    routes,
    /** stop() の後に、また HA を見始める（作った時は、もう見ている）。 */
    start() {
      watch();
    },
    /** HA を見るのをやめる。 */
    stop() {
      stopWatching?.();
      stopWatching = null;
    },
  };
}

function failure(c: Context, error: unknown) {
  const source = asSourceError(error);
  if (source !== null) return jsonError(c, SOURCE_ERRORS[source.code], source.code, source.message);
  const code = prismaErrorCode(error);
  if (code === RECORD_NOT_FOUND) return notFound(c);
  if (code === FOREIGN_KEY_VIOLATION) return jsonError(c, 400, "room_not_found", "その部屋は無い");
  if (code === UNIQUE_VIOLATION) {
    return jsonError(
      c,
      409,
      "switch_already_placed",
      "その照明・スイッチは、もうほかの部屋に置いてある",
    );
  }
  throw error;
}

function notFound(c: Context) {
  return jsonError(c, 404, "switch_not_found", "その照明・スイッチは無い");
}
