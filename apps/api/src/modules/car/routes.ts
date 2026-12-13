// 「車が家にあるか」。管理者が選んだカメラの 1 枚から特徴を取り、覚えた見本（ある時・ない時）と比べて決める。
// 読み書きするのは car_watch（1 行）と car_references だけ。カメラの 1 枚・絵の特徴・カメラの一覧は ports（中身は app.ts が渡す）。
// 決め方（数の計算）は judge.ts。ここは、絵を取る・覚える・確かめる・時々見張る、の流れ。
import {
  CAR_REFERENCE_LIMIT,
  type Car,
  type CarCheck,
  type CarCheckResponse,
  type CarLabel,
  type CarReference,
  type CarReferenceResponse,
  type CarRegion,
  type CarResponse,
  type CarState,
  type CarWatch,
  type CarWatchResponse,
  carStateSchema,
  createCarReferenceRequestSchema,
  updateCarWatchRequestSchema,
} from "@comu/shared";
import type { Context } from "hono";
import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { z } from "zod";
import { db } from "../../platform/db";
import { events } from "../../platform/events";
import { allowSlowReply, jsonError, validate } from "../../platform/http";
import { type AppEnv, requireAdmin, requirePrincipal } from "../../platform/principal";
import { redis } from "../../platform/redis";
import { fileResponse, imageTypeOf } from "../../platform/upload";
import { advance, fail, INITIAL_PROGRESS, judge, type Progress } from "./judge";
import type { CarCamera, CarPorts } from "./ports";

/** 確かめる間（秒）の既定。 */
const DEFAULT_CHECK_SECONDS = 60;
/**
 * 絵を取って特徴を取るまでの、返事を待つ長さ（秒）。HA がカメラの 1 枚を返すのを、homeassistant が 10 秒まで待つので、
 * Bun が、何も流れない頼みを 10 秒で切る前に、延ばしておく。
 */
const SLOW_REPLY_SECONDS = 30;
/** api が何台あっても、1 台だけが確かめるための、Redis の鍵。 */
const LOCK_KEY = "car:check";
const WATCH_ID = 1;

type CarErrorCode =
  | "vision_unavailable"
  | "car_camera_not_chosen"
  | "car_camera_not_found"
  | "car_camera_unavailable"
  | "car_reference_limit"
  | "car_reference_not_found";

class CarError extends Error {
  constructor(
    readonly code: CarErrorCode,
    readonly status: ContentfulStatusCode,
    message: string,
  ) {
    super(message);
    this.name = "CarError";
  }
}

type WatchRow = {
  cameraId: string | null;
  regionX: number | null;
  regionY: number | null;
  regionWidth: number | null;
  regionHeight: number | null;
  state: string;
  stateSince: Date | null;
  pendingState: string | null;
  pendingCount: number;
  failCount: number;
  lastState: string | null;
  lastHomeScore: number | null;
  lastAwayScore: number | null;
  lastCheckedAt: Date | null;
};

const EMPTY_WATCH: WatchRow = {
  cameraId: null,
  regionX: null,
  regionY: null,
  regionWidth: null,
  regionHeight: null,
  state: "unknown",
  stateSince: null,
  pendingState: null,
  pendingCount: 0,
  failCount: 0,
  lastState: null,
  lastHomeScore: null,
  lastAwayScore: null,
  lastCheckedAt: null,
};

const idParam = validate("param", z.object({ id: z.uuid() }));
const snapshotQuery = validate("query", z.object({ cameraId: z.uuid().optional() }));

function stateOf(value: string | null): CarState {
  const parsed = carStateSchema.safeParse(value);
  return parsed.success ? parsed.data : "unknown";
}

function regionOf(row: WatchRow): CarRegion | null {
  const { regionX: x, regionY: y, regionWidth: width, regionHeight: height } = row;
  return x === null || y === null || width === null || height === null
    ? null
    : { x, y, width, height };
}

function progressOf(row: WatchRow): Progress {
  return {
    state: stateOf(row.state),
    stateSince: row.stateSince,
    pendingState: row.pendingState === null ? null : stateOf(row.pendingState),
    pendingCount: row.pendingCount,
    failCount: row.failCount,
  };
}

function lastCheckOf(row: WatchRow): CarCheck | null {
  if (row.lastCheckedAt === null || row.lastState === null) return null;
  return {
    state: stateOf(row.lastState),
    homeScore: row.lastHomeScore,
    awayScore: row.lastAwayScore,
    at: row.lastCheckedAt.toISOString(),
  };
}

function sameRegion(a: CarRegion | null, b: CarRegion | null): boolean {
  if (a === null || b === null) return a === b;
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

function toReference(row: { id: string; label: string; createdAt: Date }): CarReference {
  return {
    id: row.id,
    label: row.label === "home" ? "home" : "away",
    createdAt: row.createdAt.toISOString(),
  };
}

/** ports が断った訳（`code` を持つ Error）の、その code。知らない物は null。 */
function portCodeOf(error: unknown): string | null {
  if (!(error instanceof Error) || !("code" in error)) return null;
  const code = (error as { code: unknown }).code;
  return typeof code === "string" ? code : null;
}

export type CarOptions = CarPorts & {
  /** 確かめる間（秒）。省けば 60 */
  checkSeconds?: number;
};

/** 車の api（`/api/car`）と、見張り。 */
export function createCar(options: CarOptions) {
  const { vision, cameras, homeAssistant } = options;
  const checkSeconds = options.checkSeconds ?? DEFAULT_CHECK_SECONDS;

  let timer: ReturnType<typeof setInterval> | null = null;
  let stopListening: (() => void) | null = null;
  /** 確かめる・見本を変えるのは、1 つずつ（進み具合を、同時に書き換えない） */
  let queue: Promise<unknown> = Promise.resolve();

  function serial<T>(work: () => Promise<T>): Promise<T> {
    const result = queue.then(work);
    queue = result.catch(() => undefined);
    return result;
  }

  async function loadWatch(): Promise<WatchRow> {
    return (await db.carWatch.findUnique({ where: { id: WATCH_ID } })) ?? EMPTY_WATCH;
  }

  /** いまのモデルで取った見本の数（種類ごと）。モデルが無ければ、どれも 0。 */
  async function usableCounts(): Promise<Record<CarLabel, number>> {
    const counts = { home: 0, away: 0 };
    if (!vision.enabled || vision.modelName === null) return counts;
    const groups = await db.carReference.groupBy({
      by: ["label"],
      where: { modelName: vision.modelName },
      _count: { _all: true },
    });
    for (const group of groups) {
      if (group.label === "home" || group.label === "away") counts[group.label] = group._count._all;
    }
    return counts;
  }

  function isWatching(row: WatchRow, counts: Record<CarLabel, number>): boolean {
    return vision.enabled && row.cameraId !== null && counts.home > 0 && counts.away > 0;
  }

  async function currentCar(): Promise<Car> {
    const [row, counts] = await Promise.all([loadWatch(), usableCounts()]);
    const watching = isWatching(row, counts);
    const state = watching ? stateOf(row.state) : "unknown";
    return {
      enabled: vision.enabled,
      watching,
      state,
      since: state === "unknown" ? null : (row.stateSince?.toISOString() ?? null),
      checkedAt: watching ? (row.lastCheckedAt?.toISOString() ?? null) : null,
    };
  }

  async function currentWatch(): Promise<CarWatch> {
    const row = await loadWatch();
    const references =
      row.cameraId === null || vision.modelName === null
        ? []
        : await db.carReference.findMany({
            where: { modelName: vision.modelName },
            select: { id: true, label: true, createdAt: true },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          });
    return {
      cameraId: row.cameraId,
      region: regionOf(row),
      references: references.map(toReference),
      lastCheck: lastCheckOf(row),
      modelName: vision.modelName,
    };
  }

  /** 進み具合と、最後に確かめた結果を、初めに戻す時の値。 */
  const RESET = {
    state: INITIAL_PROGRESS.state,
    stateSince: null,
    pendingState: null,
    pendingCount: 0,
    failCount: 0,
    lastState: null,
    lastHomeScore: null,
    lastAwayScore: null,
    lastCheckedAt: null,
  } as const;

  /**
   * 使えなくなった物を片付ける: カメラが消された（cameraId が null になった）のに残っている見本と様子、
   * いまのモデルと違うモデルで取った見本（比べられない）。何かを変えたら true。
   */
  async function reconcile(): Promise<boolean> {
    const row = await loadWatch();
    let changed = false;
    if (row.cameraId === null) {
      const { count } = await db.carReference.deleteMany({});
      const stale = stateOf(row.state) !== "unknown" || row.lastCheckedAt !== null;
      if (stale) await db.carWatch.updateMany({ where: { id: WATCH_ID }, data: RESET });
      changed = count > 0 || stale;
    } else if (vision.enabled && vision.modelName !== null) {
      const { count } = await db.carReference.deleteMany({
        where: { modelName: { not: vision.modelName } },
      });
      if (count > 0) {
        console.warn(
          `car: いまのモデル（${vision.modelName}）と違うモデルの見本を ${count} 枚、消した`,
        );
        await db.carWatch.updateMany({ where: { id: WATCH_ID }, data: RESET });
        changed = true;
      }
    }
    return changed;
  }

  async function findCamera(cameraId: string): Promise<CarCamera | null> {
    return (await cameras.list()).find((camera) => camera.id === cameraId) ?? null;
  }

  /** そのカメラの、いまの 1 枚。取れない時は CarError。 */
  async function snapshotOf(camera: CarCamera): Promise<Uint8Array> {
    if (!camera.available) {
      throw new CarError("car_camera_unavailable", 503, "そのカメラは、いま映せない");
    }
    try {
      return await homeAssistant.cameraSnapshot(camera.entityId);
    } catch (error) {
      const code = portCodeOf(error);
      if (code === "home_assistant_unavailable" || code === "camera_not_in_home_assistant") {
        throw new CarError("car_camera_unavailable", 503, "そのカメラは、いま映せない");
      }
      if (code === "camera_snapshot_failed") {
        throw new CarError("car_camera_unavailable", 502, "カメラの絵を取れない");
      }
      throw error;
    }
  }

  /** ports（vision）の断りを、CarError に直す。 */
  function asVisionFailure(error: unknown): unknown {
    const code = portCodeOf(error);
    if (code === "vision_unavailable") {
      return new CarError("vision_unavailable", 503, "絵のモデルが使えない");
    }
    if (code === "vision_image_unreadable") {
      return new CarError("car_camera_unavailable", 502, "カメラの絵が、絵として読めない");
    }
    return error;
  }

  function requireVision(): string {
    if (!vision.enabled || vision.modelName === null) {
      throw new CarError("vision_unavailable", 503, "絵のモデルが入っていない");
    }
    return vision.modelName;
  }

  /** 見るカメラ。選んでいない・消された時は CarError。 */
  async function requireCamera(row: WatchRow): Promise<CarCamera> {
    const camera = row.cameraId === null ? null : await findCamera(row.cameraId);
    if (camera === null) {
      throw new CarError("car_camera_not_chosen", 409, "見るカメラを、選んでいない");
    }
    return camera;
  }

  /**
   * いま確かめる。絵を取り、特徴を取り、見本と比べ、進み具合を進める。様子が変わったら、知らせる。
   * 絵や特徴を取れない時は CarError（進み具合は、変えない。数えるのは、見張りの時だけ）。
   */
  async function check(): Promise<CarCheck> {
    const modelName = requireVision();
    const row = await loadWatch();
    const camera = await requireCamera(row);
    const image = await snapshotOf(camera);
    let embedding: Float32Array;
    try {
      embedding = await vision.embed(image, regionOf(row));
    } catch (error) {
      throw asVisionFailure(error);
    }
    const references = await db.carReference.findMany({
      where: { modelName },
      select: { label: true, embedding: true, modelName: true },
    });
    const before = progressOf(row);
    const verdict = judge({
      embedding,
      modelName,
      references: references.map((reference) => ({
        label: reference.label === "home" ? "home" : "away",
        embedding: reference.embedding,
        modelName: reference.modelName,
      })),
      previous: before.state,
    });
    const at = new Date();
    const after = advance(before, verdict.state, at);
    // 確かめている間に、カメラか範囲を変えられていたら、書かない（その絵は、前の設定の物）
    const { count } = await db.carWatch.updateMany({
      where: { id: WATCH_ID, cameraId: row.cameraId },
      data: {
        ...after,
        lastState: verdict.state,
        lastHomeScore: verdict.homeScore,
        lastAwayScore: verdict.awayScore,
        lastCheckedAt: at,
      },
    });
    if (count > 0 && after.state !== before.state) await events.emit("car.changed", {});
    return { ...verdict, at: at.toISOString() };
  }

  /**
   * 見張りの 1 回。見張っていない（モデルが無い・カメラを選んでいない・見本が足りない）時は、何もしない。
   * 絵を取れない時は、数える（3 回続いたら、分からないにする）。
   */
  async function tick(): Promise<void> {
    await serial(async () => {
      if (await reconcile()) await events.emit("car.changed", {});
      const [row, counts] = await Promise.all([loadWatch(), usableCounts()]);
      if (!isWatching(row, counts)) return;
      try {
        await check();
      } catch (error) {
        if (!(error instanceof CarError)) console.error("car: 確かめるのに失敗した", error);
        const before = progressOf(row);
        const after = fail(before);
        await db.carWatch.updateMany({
          where: { id: WATCH_ID, cameraId: row.cameraId },
          data: after,
        });
        if (after.state !== before.state) await events.emit("car.changed", {});
      }
    });
  }

  /** 時が来た時の 1 回。api が何台あっても、その間に確かめるのは 1 台だけ（Redis の鍵を取れた 1 台）。 */
  async function runScheduled(): Promise<void> {
    try {
      const lockMs = Math.max(100, checkSeconds * 1000 - 500);
      const first = await redis.send("SET", [LOCK_KEY, "1", "NX", "PX", String(lockMs)]);
      if (first === null) return;
      await tick();
    } catch (error) {
      console.error("car: 見張りに失敗した", error);
    }
  }

  const routes = new Hono<AppEnv>()
    // 車が家にあるか（見られる人と端末の全部）
    .get("/", requirePrincipal, async (c) => {
      return c.json({ car: await currentCar() } satisfies CarResponse, 200);
    })
    // 見張りの設定と、見本の一覧（管理者だけ）
    .get("/watch", requireAdmin, async (c) => {
      if (await serial(reconcile)) await events.emit("car.changed", {});
      return c.json({ watch: await currentWatch() } satisfies CarWatchResponse, 200);
    })
    // 見るカメラと範囲を決める。変わったら、見本は全部消える（見本は、そのカメラの、その範囲の絵なので）
    .put("/watch", requireAdmin, validate("json", updateCarWatchRequestSchema), async (c) => {
      const body = c.req.valid("json");
      try {
        if (body.cameraId !== null && (await findCamera(body.cameraId)) === null) {
          throw new CarError("car_camera_not_found", 422, "そのカメラは無い");
        }
        await serial(async () => {
          const row = await loadWatch();
          if (row.cameraId === body.cameraId && sameRegion(regionOf(row), body.region)) return;
          const data = {
            cameraId: body.cameraId,
            regionX: body.region?.x ?? null,
            regionY: body.region?.y ?? null,
            regionWidth: body.region?.width ?? null,
            regionHeight: body.region?.height ?? null,
            ...RESET,
          };
          await db.$transaction([
            db.carReference.deleteMany({}),
            db.carWatch.upsert({
              where: { id: WATCH_ID },
              create: { id: WATCH_ID, ...data },
              update: data,
            }),
          ]);
          await events.emit("car.changed", {});
        });
      } catch (error) {
        return failure(c, error);
      }
      return c.json({ watch: await currentWatch() } satisfies CarWatchResponse, 200);
    })
    // カメラの、いまの 1 枚（範囲を決める画面が使う）。`cameraId` が無ければ、いま選んであるカメラ
    .get("/snapshot", requireAdmin, snapshotQuery, async (c) => {
      allowSlowReply(c, SLOW_REPLY_SECONDS);
      try {
        const { cameraId } = c.req.valid("query");
        let camera: CarCamera | null;
        if (cameraId === undefined) {
          camera = await requireCamera(await loadWatch());
        } else {
          camera = await findCamera(cameraId);
          if (camera === null) throw new CarError("car_camera_not_found", 422, "そのカメラは無い");
        }
        const image = await snapshotOf(camera);
        const contentType = imageTypeOf(image);
        if (contentType === null) {
          throw new CarError("car_camera_unavailable", 502, "カメラの絵が、絵として読めない");
        }
        return c.body(new Uint8Array(image), 200, {
          "Content-Type": contentType,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        });
      } catch (error) {
        return failure(c, error);
      }
    })
    // いまのカメラの絵を、見本として覚える
    .post(
      "/references",
      requireAdmin,
      validate("json", createCarReferenceRequestSchema),
      async (c) => {
        const { label } = c.req.valid("json");
        allowSlowReply(c, SLOW_REPLY_SECONDS);
        try {
          const reference = await serial(async () => {
            const modelName = requireVision();
            const row = await loadWatch();
            const camera = await requireCamera(row);
            const count = await db.carReference.count({ where: { label, modelName } });
            if (count >= CAR_REFERENCE_LIMIT) {
              throw new CarError(
                "car_reference_limit",
                409,
                `見本は、1 つの種類に ${CAR_REFERENCE_LIMIT} 枚まで`,
              );
            }
            const image = await snapshotOf(camera);
            const region = regionOf(row);
            let embedding: Float32Array;
            let thumbnail: Uint8Array;
            try {
              embedding = await vision.embed(image, region);
              thumbnail = await vision.thumbnail(image, region);
            } catch (error) {
              throw asVisionFailure(error);
            }
            // 絵を取っている間に、カメラか範囲を変えられていたら、覚えない
            const now = await loadWatch();
            if (now.cameraId !== row.cameraId || !sameRegion(regionOf(now), region)) {
              throw new CarError("car_camera_not_chosen", 409, "見るカメラか範囲が、変わった");
            }
            return db.carReference.create({
              data: {
                label,
                embedding: Array.from(embedding),
                modelName,
                thumbnail: new Uint8Array(thumbnail),
              },
              select: { id: true, label: true, createdAt: true },
            });
          });
          await events.emit("car.changed", {});
          return c.json({ reference: toReference(reference) } satisfies CarReferenceResponse, 201);
        } catch (error) {
          return failure(c, error);
        }
      },
    )
    // 見本の小さな絵（JPEG）。見本は、作った後で変わらないので、ブラウザに長く覚えさせる
    .get("/references/:id/picture", requireAdmin, idParam, async (c) => {
      const { id } = c.req.valid("param");
      const row = await db.carReference.findUnique({ where: { id }, select: { thumbnail: true } });
      if (row === null) return jsonError(c, 404, "car_reference_not_found", "その見本は無い");
      return fileResponse(c, { bytes: row.thumbnail, contentType: "image/jpeg" }, true);
    })
    .delete("/references/:id", requireAdmin, idParam, async (c) => {
      const { id } = c.req.valid("param");
      try {
        await serial(async () => {
          const { count } = await db.carReference.deleteMany({ where: { id } });
          if (count === 0) throw new CarError("car_reference_not_found", 404, "その見本は無い");
          // 「ある時」「ない時」のどちらかの見本が無くなったら、決められない。様子を、初めに戻す
          const [row, counts] = await Promise.all([loadWatch(), usableCounts()]);
          if (!isWatching(row, counts)) {
            await db.carWatch.updateMany({ where: { id: WATCH_ID }, data: RESET });
          }
        });
      } catch (error) {
        return failure(c, error);
      }
      await events.emit("car.changed", {});
      return c.body(null, 204);
    })
    // いま確かめる（管理者が、見本を足した後に、どう決まるかを見る）
    .post("/check", requireAdmin, async (c) => {
      allowSlowReply(c, SLOW_REPLY_SECONDS);
      try {
        return c.json({ check: await serial(check) } satisfies CarCheckResponse, 200);
      } catch (error) {
        return failure(c, error);
      }
    });

  return {
    routes,
    /** 見張りを始める（`checkSeconds` ごとに確かめる）。カメラが消された時の片付けも、ここから。 */
    start() {
      if (timer !== null) return;
      timer = setInterval(() => void runScheduled(), checkSeconds * 1000);
      // カメラが消されると、car_watch の cameraId は null になる（外部キー）。残った見本と様子を片付ける
      stopListening = events.on("cameras.changed", async () => {
        if (await serial(reconcile)) await events.emit("car.changed", {});
      });
    },
    /** 見張りをやめる。 */
    async stop() {
      if (timer !== null) clearInterval(timer);
      timer = null;
      stopListening?.();
      stopListening = null;
      // 走っている 1 回が終わるのを待つ
      await queue.catch(() => undefined);
    },
    /** 見張りの 1 回（試験で、時を待たずに回す）。 */
    tick,
    /** 時が来た時の 1 回（Redis の鍵を取れた時だけ、確かめる。試験で使う）。 */
    runScheduled,
  };
}

function failure(c: Context, error: unknown) {
  if (error instanceof CarError) return jsonError(c, error.status, error.code, error.message);
  throw error;
}
