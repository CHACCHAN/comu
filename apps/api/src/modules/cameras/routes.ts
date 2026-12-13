// カメラの一覧と、管理者による追加・変更・削除、映像のつなぎの取り次ぎ。読み書きするのは cameras テーブルだけ。
// カメラそのものは Home Assistant（HA）にあり、HA とは ports で話す（中身は app.ts が渡す）。
// 「その部屋があるか」は rooms に聞かず、roomId の外部キーが断った時のエラーで知る（devices と同じ）。
import {
  type Camera,
  type CameraListResponse,
  type CameraResponse,
  type CameraSourcesResponse,
  cameraOfferRequestSchema,
  cameraPanTiltRequestSchema,
  createCameraRequestSchema,
  encodeCameraSignal,
  updateCameraRequestSchema,
} from "@comu/shared";
import type { Context } from "hono";
import { Hono } from "hono";
import { z } from "zod";
import { db, prismaErrorCode } from "../../platform/db";
import { events } from "../../platform/events";
import { allowSlowReply, jsonError, validate } from "../../platform/http";
import { type AppEnv, requireAdmin, requirePrincipal } from "../../platform/principal";
import {
  type CameraPorts,
  SOURCE_ERROR_CODES,
  type SourceDevice,
  type SourceErrorCode,
} from "./ports";

/** 首振りの返事を待つ長さ（秒）。HA の答えを待つ長さ（10 秒）より長く。 */
const PAN_TILT_REPLY_SECONDS = 20;
const FOREIGN_KEY_VIOLATION = "P2003";
const RECORD_NOT_FOUND = "P2025";
const UNIQUE_VIOLATION = "P2002";

/** HA が断った時の、画面に返す status。 */
const SOURCE_ERRORS = {
  home_assistant_unavailable: 503,
  camera_not_in_home_assistant: 422,
  camera_stream_failed: 502,
  camera_cannot_pan_tilt: 422,
  camera_pan_tilt_failed: 502,
} as const satisfies Record<SourceErrorCode, number>;

/** 同時に開いておける、映像のつなぎの数（api 全体で）。 */
const DEFAULT_MAX_SESSIONS = 32;
/**
 * つなぎの流れが黙ったままにならないように、空の行を送る間（ミリ秒）。
 * Bun のサーバーと、間の取り次ぎ（Traefik・Caddy）は、長く黙った流れを切る。切れると、画面は「映像が止まりました」になり、HA の側も閉じる。
 * Bun が切る長さ（`SIGNAL_IDLE_SECONDS`。延ばさなければ 10 秒）より、十分に短くする。
 */
const DEFAULT_KEEPALIVE_MS = 8_000;
/**
 * つなぎの流れが、黙っていてよい長さ（秒）。Bun は、何も流れない頼みを 10 秒で切るので、この道だけ延ばす
 * （HA の答えを待つ間＝10 秒まで、と、空の行の間の、どちらよりも長く）。
 */
const SIGNAL_IDLE_SECONDS = 30;
const KEEPALIVE = new TextEncoder().encode("\n");

const idParam = validate("param", z.object({ id: z.uuid() }));

type CameraRow = { id: string; name: string; roomId: string; entityId: string; createdAt: Date };

class SourceError extends Error {
  constructor(
    readonly code: SourceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "SourceError";
  }
}

/** ports が断った訳（`code` を持つ Error）を、SourceError に直す。知らない物は、そのまま投げる。 */
function asSourceError(error: unknown): SourceError | null {
  if (error instanceof SourceError) return error;
  if (!(error instanceof Error) || !("code" in error)) return null;
  const code = (error as { code: unknown }).code;
  return SOURCE_ERROR_CODES.includes(code as SourceErrorCode)
    ? new SourceError(code as SourceErrorCode, error.message)
    : null;
}

export type CamerasOptions = CameraPorts & {
  /** 試験で、上限を変える */
  maxSessions?: number;
  keepAliveMs?: number;
};

/** カメラの api（`/api/cameras`）。 */
export function createCameras(options: CamerasOptions) {
  const { homeAssistant } = options;
  const maxSessions = options.maxSessions ?? DEFAULT_MAX_SESSIONS;
  const keepAliveMs = options.keepAliveMs ?? DEFAULT_KEEPALIVE_MS;

  /** いま開いている映像のつなぎ（カメラの id ごと）。カメラを消した・変えた時に閉じる。 */
  const sessions = new Map<string, Set<(code: string) => void>>();
  const openSessions = () => [...sessions.values()].reduce((sum, set) => sum + set.size, 0);

  function endSessions(cameraId: string, code: string) {
    for (const end of [...(sessions.get(cameraId) ?? [])]) end(code);
  }

  /** HA を見るのをやめる関数（見ていない間は null） */
  let stopWatching: (() => void) | null = null;

  /** HA のつながりか、HA のカメラが変わったら、画面に取り直してもらう（「映せるか」が変わる） */
  function watch() {
    if (stopWatching !== null) return;
    stopWatching = homeAssistant.onChange(() => {
      void events.emit("cameras.changed", {}).catch(() => {});
    });
  }
  watch();

  function toCamera(row: CameraRow): Camera {
    const connected = homeAssistant.status === "connected";
    const source = homeAssistant.cameras().find((camera) => camera.entityId === row.entityId);
    return {
      id: row.id,
      name: row.name,
      roomId: row.roomId,
      entityId: row.entityId,
      available: connected && source?.available === true,
      panTilt: connected && source?.panTilt === true,
      panTiltHome: connected && source?.panTilt === true && source.panTiltHome === true,
      createdAt: row.createdAt.toISOString(),
    };
  }

  /** 部屋に置く前に、HA にそのカメラがあるかを確かめる。 */
  function requireSource(entityId: string) {
    if (homeAssistant.status !== "connected") {
      throw new SourceError("home_assistant_unavailable", "HA につながっていない");
    }
    if (!homeAssistant.cameras().some((camera) => camera.entityId === entityId)) {
      throw new SourceError("camera_not_in_home_assistant", "HA に、そのカメラが無い");
    }
  }

  const routes = new Hono<AppEnv>()
    .get("/", requirePrincipal, async (c) => {
      const rows = await db.camera.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
      return c.json({ cameras: rows.map(toCamera) } satisfies CameraListResponse, 200);
    })
    // HA にあるカメラと、ほかの機器（管理者が、部屋に置く物を選ぶ一覧）。もう置いてあるカメラには、そのカメラの id が付く。
    // いま置けるのは、カメラと、照明・スイッチ（switches の一覧）。どれも無い機器は、置けない物として一覧に出す（otherDevices）
    .get("/sources", requireAdmin, async (c) => {
      const placed = new Map(
        (await db.camera.findMany({ select: { id: true, entityId: true } })).map((row) => [
          row.entityId,
          row.id,
        ]),
      );
      const cameras = homeAssistant.cameras();
      const sources = cameras.map((camera) => ({
        entityId: camera.entityId,
        name: camera.name,
        available: camera.available,
        cameraId: placed.get(camera.entityId) ?? null,
      }));
      // カメラのある機器は、カメラの行で出ているので、入れない。照明かスイッチのある機器も、置ける物なので入れない
      // （照明とスイッチの一覧は、switches の `GET /api/switches/sources`）
      const known = new Set(cameras.map((camera) => camera.entityId));
      const otherDevices = homeAssistant
        .devices()
        .filter(
          (device) =>
            !device.cameraEntityIds.some((entityId) => known.has(entityId)) &&
            device.switchEntityIds.length === 0,
        )
        .map((device) => ({ id: device.id, name: device.name, detail: deviceDetail(device) }));
      return c.json(
        { status: homeAssistant.status, sources, otherDevices } satisfies CameraSourcesResponse,
        200,
      );
    })
    .post("/", requireAdmin, validate("json", createCameraRequestSchema), async (c) => {
      const body = c.req.valid("json");
      try {
        requireSource(body.entityId);
        const row = await db.camera.create({ data: body });
        await events.emit("cameras.changed", {});
        return c.json({ camera: toCamera(row) } satisfies CameraResponse, 201);
      } catch (error) {
        return failure(c, error);
      }
    })
    // 名前と部屋だけを変える時は、HA に聞かない。カメラ（エンティティ）を替える時は、HA にあるかを確かめる
    .patch(
      "/:id",
      requireAdmin,
      idParam,
      validate("json", updateCameraRequestSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const body = c.req.valid("json");
        try {
          const row = await db.camera.findUnique({ where: { id } });
          if (row === null) return notFound(c);
          const replaced = body.entityId !== undefined && body.entityId !== row.entityId;
          if (replaced && body.entityId !== undefined) requireSource(body.entityId);
          const updated = await db.camera.update({ where: { id }, data: body });
          // 見ている画面は、新しいカメラでつなぎ直す
          if (replaced) endSessions(id, "camera_changed");
          await events.emit("cameras.changed", {});
          return c.json({ camera: toCamera(updated) } satisfies CameraResponse, 200);
        } catch (error) {
          return failure(c, error);
        }
      },
    )
    .delete("/:id", requireAdmin, idParam, async (c) => {
      const { id } = c.req.valid("param");
      try {
        await db.camera.delete({ where: { id } });
      } catch (error) {
        return failure(c, error);
      }
      endSessions(id, "camera_changed");
      await events.emit("cameras.changed", {});
      return c.body(null, 204);
    })
    // 首振り（上下左右に 1 歩か、元の向きへ）。見られる人と端末の全部が動かせる（見ているのと同じ人たち）
    .post(
      "/:id/pan-tilt",
      requirePrincipal,
      idParam,
      validate("json", cameraPanTiltRequestSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const row = await db.camera.findUnique({ where: { id } });
        if (row === null) return notFound(c);
        // HA が答えるのを、homeassistant が 10 秒まで待つので、Bun が、何も流れない頼みを 10 秒で切る前に延ばす
        allowSlowReply(c, PAN_TILT_REPLY_SECONDS);
        try {
          await homeAssistant.panTilt(row.entityId, c.req.valid("json").direction);
        } catch (error) {
          return failure(c, error);
        }
        return c.body(null, 204);
      },
    )
    // 映像のつなぎ（WebRTC）。画面の offer を HA へ渡し、HA の answer と候補を、行ごとの流れ（NDJSON）で返す。
    // 画面が流れを閉じると、HA の側のつなぎも閉じる。見られるのは、部屋を見られる人と端末の全部
    .post(
      "/:id/webrtc",
      requirePrincipal,
      idParam,
      validate("json", cameraOfferRequestSchema),
      async (c) => {
        const { id } = c.req.valid("param");
        const { offer } = c.req.valid("json");
        const row = await db.camera.findUnique({ where: { id } });
        if (row === null) return notFound(c);
        if (openSessions() >= maxSessions) {
          return jsonError(c, 503, "camera_busy", "映像のつなぎが多すぎる");
        }

        // 流れは、画面が閉じるまで開いたまま。Bun が、黙った流れを 10 秒で切らないように、延ばす
        allowSlowReply(c, SIGNAL_IDLE_SECONDS);

        const encoder = new TextEncoder();
        let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
        let ended = false;
        let source: { close(): Promise<void> } | null = null;
        let keepAlive: ReturnType<typeof setInterval> | undefined;
        const live = sessions.get(id) ?? new Set();
        sessions.set(id, live);

        /** 流れを終える（何度呼んでもよい）。code があれば、終える前に、訳を送る */
        const end = (code?: string, message?: string) => {
          if (ended) return;
          ended = true;
          clearInterval(keepAlive);
          live.delete(end);
          if (live.size === 0 && sessions.get(id) === live) sessions.delete(id);
          void source?.close().catch(() => {});
          if (controller === null) return;
          try {
            if (code !== undefined) {
              controller.enqueue(
                encoder.encode(encodeCameraSignal({ type: "error", code, message })),
              );
            }
            controller.close();
          } catch {
            // 画面が、もう閉じている
          }
        };
        live.add(end);

        const body = new ReadableStream<Uint8Array>(
          {
            start(streamController) {
              controller = streamController;
            },
            cancel() {
              end();
            },
          },
          { highWaterMark: 64 * 1024, size: (chunk) => chunk?.byteLength ?? 0 },
        );

        try {
          source = await homeAssistant.startWebRtc(row.entityId, offer, (signal) => {
            if (ended || controller === null) return;
            if (signal.type === "error") {
              end(signal.code, signal.message);
              return;
            }
            controller.enqueue(encoder.encode(encodeCameraSignal(signal)));
          });
        } catch (error) {
          end();
          return failure(c, error);
        }
        // 始めている間に、画面が閉じた・カメラが消された
        if (ended) {
          void source.close().catch(() => {});
          return c.body(null, 204);
        }
        keepAlive = setInterval(() => {
          try {
            controller?.enqueue(KEEPALIVE);
          } catch {
            end();
          }
        }, keepAliveMs);
        return c.body(body, 200, {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          // Caddy・nginx などに、溜めずに流してもらう
          "X-Accel-Buffering": "no",
        });
      },
    );

  return {
    routes,
    /** 部屋に置いたカメラの全部（ほかのモジュールが、app.ts を通して使う。いまは car）。 */
    async list(): Promise<Camera[]> {
      const rows = await db.camera.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
      return rows.map(toCamera);
    },
    /** stop() の後に、また HA を見始める（作った時は、もう見ている）。 */
    start() {
      watch();
    },
    /** 開いている映像のつなぎを、全部閉じ、HA を見るのをやめる。 */
    stop() {
      stopWatching?.();
      stopWatching = null;
      for (const id of [...sessions.keys()]) endSessions(id, "home_assistant_disconnected");
    },
    /** いま開いている映像のつなぎの数（試験で見る）。 */
    get openSessions(): number {
      return openSessions();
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
    return jsonError(c, 409, "camera_already_placed", "そのカメラは、もうほかの部屋に置いてある");
  }
  throw error;
}

/** 機器のメーカーと型番（「Philips Hue white」など）。どちらも無ければ null。 */
function deviceDetail(device: SourceDevice): string | null {
  const parts = [device.manufacturer, device.model]
    .map((part) => part?.trim() ?? "")
    .filter((part) => part !== "");
  return parts.length > 0 ? parts.join(" ") : null;
}

function notFound(c: Context) {
  return jsonError(c, 404, "camera_not_found", "そのカメラは無い");
}
