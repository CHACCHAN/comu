import type { HomeWidgetKind } from "@comu/shared";
import type { ReactNode } from "react";
import { ClockIcon, ImageIcon, NewsIcon, PulseIcon, WeatherIcon } from "../../ui/icons";

/** ホームに置ける物の、名前と印。ホームの画面と、管理の「ホームの配置を変える」で、同じ言葉を使う。 */
export const WIDGETS: Record<HomeWidgetKind, { name: string; icon: ReactNode; detail: string }> = {
  clock: { name: "時計", icon: <ClockIcon />, detail: "時刻と日付" },
  weather: { name: "天気予報", icon: <WeatherIcon />, detail: "いまの天気と、これからの予報" },
  news: { name: "ニュース", icon: <NewsIcon />, detail: "新しい見出しが、順に出る" },
  photos: { name: "写真", icon: <ImageIcon />, detail: "入れた写真が、順に出る" },
  now: { name: "いまの様子", icon: <PulseIcon />, detail: "通話と、つながっている端末" },
};

// 面の形（`TILE`・見出し・まだ出せない時の中身）は、`ui/HomeTile.tsx`。ホームの面は、ここから取る
export { TILE, TILE_FOOT, TileChoice, TileHeading, TileNote } from "../../ui/HomeTile";
