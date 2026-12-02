// ホームの画面（スマートホームのトップ画面）のルート。配置・設定・写真立ての写真を持ち、天気予報とニュース（どちらも Home Assistant から）を渡す。
// 読み書きするのは home_board と home_photos のテーブルだけ。配置と設定は、家じゅうで同じ（行は 1 つ）。
import type {
  HomeResponse,
  NewsResponse,
  NewsSourcesResponse,
  WeatherResponse,
  WeatherSourcesResponse,
} from "@comu/shared";
import {
  DEFAULT_HOME_LAYOUT,
  HOME_PHOTO_MAX_BYTES,
  HOME_PHOTO_MAX_COUNT,
  saveHomeLayoutRequestSchema,
  updateHomeSettingsRequestSchema,
} from "@comu/shared";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../../platform/db";
import { events } from "../../platform/events";
import { jsonError, validate } from "../../platform/http";
import { type AppEnv, requireAdmin, requirePrincipal } from "../../platform/principal";
import { fileResponse, imageTypeOf, uploadLimit } from "../../platform/upload";
import { BOARD_ID, readHome, readSettings } from "./board";
import type { HomeNews } from "./news";
import type { HomeWeather } from "./weather";

const idParam = validate("param", z.object({ id: z.uuid() }));

/** 変えた後: 家じゅうの画面に知らせて、いまの全部を返す。 */
async function changed(): Promise<HomeResponse> {
  await events.emit("home.changed", {});
  return { home: await readHome() };
}

export type HomeRouteParts = {
  /** 天気予報の口（Home Assistant から取る） */
  weather: HomeWeather;
  /** ニュースの見出し（Home Assistant の feedreader が届けた物を、覚えてある） */
  news: Pick<HomeNews, "read" | "sources">;
  /** 設定が変わった後に呼ぶ（地震の知らせを、つなぐ・やめる） */
  onSettingsChanged: () => Promise<void>;
};

/** ホームのルート。 */
export function createHomeRoutes({ weather, news, onSettingsChanged }: HomeRouteParts) {
  return (
    new Hono<AppEnv>()
      .get("/", requirePrincipal, async (c) => {
        return c.json({ home: await readHome() } satisfies HomeResponse);
      })
      // 配置を、丸ごと入れ替える
      .put("/layout", requireAdmin, validate("json", saveHomeLayoutRequestSchema), async (c) => {
        const { layout } = c.req.valid("json");
        await db.homeBoard.upsert({
          where: { id: BOARD_ID },
          create: { id: BOARD_ID, layout },
          update: { layout },
        });
        return c.json(await changed(), 200);
      })
      // 本文に無いもの（undefined）は、変えない
      .patch(
        "/settings",
        requireAdmin,
        validate("json", updateHomeSettingsRequestSchema),
        async (c) => {
          const data = c.req.valid("json");
          await db.homeBoard.upsert({
            where: { id: BOARD_ID },
            create: { id: BOARD_ID, layout: DEFAULT_HOME_LAYOUT, ...data },
            update: data,
          });
          await onSettingsChanged();
          return c.json(await changed(), 200);
        },
      )
      // 天気予報。出どころを選んでいない間は、Home Assistant にも尋ねない
      .get("/weather", requirePrincipal, async (c) => {
        const { weatherSource } = await readSettings();
        if (weatherSource === null) {
          return jsonError(c, 404, "weather_not_set", "天気予報の出どころを、まだ選んでいない");
        }
        const forecast = await weather.forecast(weatherSource);
        if (forecast === null) {
          return jsonError(c, 502, "weather_unavailable", "天気予報を取れなかった");
        }
        return c.json({ weather: forecast } satisfies WeatherResponse);
      })
      // Home Assistant にある天気の一覧（管理者が、出どころを選ぶ）。つながっていない時も 200 で、
      // つながり（`homeAssistant`）と、最後に知っていた一覧を返す（画面が、訳を言う）
      .get("/weather/sources", requireAdmin, (c) => {
        return c.json(weather.sources() satisfies WeatherSourcesResponse);
      })
      // ニュースの見出し（覚えてある物。HA には尋ねない）。まだ 1 つも届いていなければ、空の一覧
      .get("/news", requirePrincipal, async (c) => {
        const { newsSources } = await readSettings();
        if (newsSources.length === 0) {
          return jsonError(c, 404, "news_not_set", "ニュースのフィードを、まだ選んでいない");
        }
        return c.json({ news: await news.read(newsSources) } satisfies NewsResponse);
      })
      // Home Assistant にあるニュースのフィードの一覧（管理者が選ぶ）。天気の一覧と同じく、つながっていない時も 200
      .get("/news/sources", requireAdmin, (c) => {
        return c.json(news.sources() satisfies NewsSourcesResponse);
      })
      // 写真立ての写真。中身は、入れ替わらない（入れ替える時は、消して足す）ので、ブラウザが長く覚える
      .get("/photos/:id", requirePrincipal, idParam, async (c) => {
        const photo = await db.homePhoto.findUnique({ where: { id: c.req.valid("param").id } });
        if (photo === null) return jsonError(c, 404, "photo_not_found", "その写真は無い");
        return fileResponse(c, photo, true);
      })
      // 本文は、写真そのもの（PNG・JPEG・WebP）
      .post("/photos", requireAdmin, uploadLimit(HOME_PHOTO_MAX_BYTES), async (c) => {
        const bytes = new Uint8Array(await c.req.arrayBuffer());
        const contentType = imageTypeOf(bytes);
        if (contentType === null) {
          return jsonError(c, 415, "unsupported_image", "PNG・JPEG・WebP の画像ではない");
        }
        if ((await db.homePhoto.count()) >= HOME_PHOTO_MAX_COUNT) {
          return jsonError(c, 409, "too_many_photos", "写真が、もう上限まで入っている");
        }
        await db.homePhoto.create({ data: { contentType, bytes } });
        return c.json(await changed(), 201);
      })
      // もう無くても、失敗にしない
      .delete("/photos/:id", requireAdmin, idParam, async (c) => {
        const { count } = await db.homePhoto.deleteMany({ where: { id: c.req.valid("param").id } });
        if (count > 0) await events.emit("home.changed", {});
        return c.body(null, 204);
      })
  );
}
