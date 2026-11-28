import type { HomeWidgetKind } from "@comu/shared";
import type { ReactNode } from "react";
import { CARD } from "../../ui/Card";
import { cx } from "../../ui/cx";
import { ClockIcon, ImageIcon, NewsIcon, PulseIcon, WeatherIcon } from "../../ui/icons";

/** ホームに置ける物の、名前と印。ホームの画面と、管理の「ホームの配置を変える」で、同じ言葉を使う。 */
export const WIDGETS: Record<HomeWidgetKind, { name: string; icon: ReactNode; detail: string }> = {
  clock: { name: "時計", icon: <ClockIcon />, detail: "時刻と日付" },
  weather: { name: "天気予報", icon: <WeatherIcon />, detail: "いまの天気と、これからの予報" },
  news: { name: "ニュース", icon: <NewsIcon />, detail: "新しい見出しが、順に出る" },
  photos: { name: "写真", icon: <ImageIcon />, detail: "入れた写真が、順に出る" },
  now: { name: "いまの様子", icon: <PulseIcon />, detail: "通話と、つながっている端末" },
};

/**
 * 置く物の面（白いカード）。中身は、面の広さに合わせて出し分ける（`[container-type:size]`。
 * 面の高さは、置いた所で決まっている: 広い画面では、ます目。狭い画面では、置く側が決める）。
 */
export const TILE = cx(CARD, "flex h-full min-h-0 flex-col overflow-hidden [container-type:size]");

/** まだ出せる物が無い時（選んでいない・取れない・写真が無い）の、面の中身。 */
export function TileNote({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 p-4 text-center">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-well text-ink-soft">
        {icon}
      </span>
      <p className="font-display font-extrabold leading-snug">{title}</p>
      {children && <p className="max-w-[24em] text-sm leading-snug text-ink-soft">{children}</p>}
    </div>
  );
}

/** 面の上の、小さな見出し（何の面か）。 */
export function TileHeading({
  icon,
  aside,
  children,
}: {
  icon: ReactNode;
  /** 右に添える一言（出どころ・場所）。 */
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-11 shrink-0 items-center gap-2 border-line border-b-[0.09rem] bg-well px-4 text-ink-soft">
      {icon}
      <h2 className="font-display font-extrabold text-ink">{children}</h2>
      {aside && <span className="ml-auto min-w-0 truncate text-sm">{aside}</span>}
    </div>
  );
}
