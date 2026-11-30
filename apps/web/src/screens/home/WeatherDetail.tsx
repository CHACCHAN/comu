import type { Weather } from "@comu/shared";
import { useState } from "react";
import { agoText } from "../../time";
import { cx } from "../../ui/cx";
import { useMinute } from "../../ui/Hero";
import { WeatherIcon } from "../../ui/icons";
import { WeatherPicture } from "../../ui/WeatherPicture";
import { barOf, clockText, dayLabel, degrees, hoursOf, japanHourKey, skyOf } from "./weather";
import { TileHeading } from "./widgets";

const ROW_HEAD =
  "sticky left-0 z-10 whitespace-nowrap bg-well px-4 py-2 text-left font-display text-lg font-extrabold leading-snug text-ink-soft [@container_(max-width:36rem)]:px-3";
/** 行の見出しの単位（「（mm）」）。狭い面では、次の行へ送る（見出しの列で、表の半分を取らない）。 */
const UNIT = "font-normal [@container_(max-width:36rem)]:block";
const CELL = "min-w-17 px-1.5 py-2 text-center text-lg tabular-nums";

/**
 * 広げた天気予報。いまの天気の下に、日を選ぶ札（きょうから 4 日）と、選んだ日の、時間ごとの予報
 * （天気・気温・雨の確率・雨の量・風）を出す。きょうは、いまの時間から先だけ。横に入りきらない分は、表を横に送る。
 */
export function WeatherDetail({ weather }: { weather: Weather }) {
  const now = useMinute();
  const [picked, setPicked] = useState<string | null>(null);
  const days = weather.days.slice(0, 4);
  // 選んでいた日が、取り直して無くなった時は、きょうに戻す
  const index = Math.max(
    0,
    days.findIndex((day) => day.date === picked),
  );
  const day = days[index];
  const current = skyOf(weather.current.code);
  if (day === undefined) return null;

  const label = dayLabel(day.date, index);
  const hours = hoursOf(weather.hours ?? [], day.date, japanHourKey(now.getTime()));
  const temperatures = hours.map((hour) => hour.temperature);
  const sun = [
    day.sunrise ? `日の出 ${clockText(day.sunrise)}` : null,
    day.sunset ? `日の入り ${clockText(day.sunset)}` : null,
  ].filter((part) => part !== null);

  return (
    <>
      <TileHeading icon={<WeatherIcon />} aside="Open-Meteo">
        {weather.placeName}の天気
      </TileHeading>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-5 pb-5 [@container_(max-width:30rem)]:px-4">
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-5 gap-y-1">
          <WeatherPicture sky={current.sky} night={!weather.current.isDay} className="h-20" />
          <p className="flex items-baseline gap-3 font-display font-extrabold leading-none">
            <span className="text-5xl tabular-nums">
              <span className="sr-only">いまの気温 </span>
              {degrees(weather.current.temperature)}
            </span>
            <span className="text-2xl leading-tight">{current.label}</span>
          </p>
        </div>

        {/* biome-ignore lint/a11y/useSemanticElements: 札の並び。fieldset の枠や legend は要らない */}
        <div
          role="group"
          aria-label="日を選ぶ"
          className="grid shrink-0 grid-cols-2 gap-2.5 sm:grid-cols-4"
        >
          {days.map((each, at) => {
            const sky = skyOf(each.code);
            const chosen = at === index;
            return (
              <button
                key={each.date}
                type="button"
                aria-pressed={chosen}
                onClick={() => setPicked(each.date)}
                className={cx(
                  "pressable flex min-h-touch-lg min-w-0 items-center justify-center gap-3 rounded-md border-[0.12rem] px-3 py-2",
                  // 狭い面では、絵を上に、字を下に（日付を切らない）
                  "[@container_(max-width:30rem)]:flex-col [@container_(max-width:30rem)]:items-start [@container_(max-width:30rem)]:gap-1",
                  chosen ? "border-frame bg-frame-wash" : "border-line bg-surface",
                )}
              >
                <WeatherPicture
                  sky={sky.sky}
                  className="h-12 shrink-0 [@container_(max-width:30rem)]:h-10"
                />
                <span className="flex min-w-0 flex-col items-start text-left leading-snug">
                  <span className="whitespace-nowrap font-display text-xl font-extrabold [@container_(max-width:30rem)]:text-lg">
                    {dayLabel(each.date, at)}
                  </span>
                  <span className="sr-only">{sky.label}</span>
                  {/* 狭い時は、雨の確率ごと、次の行へ送る */}
                  <span className="flex flex-wrap gap-x-2.5 text-lg tabular-nums">
                    <span className="whitespace-nowrap">
                      {degrees(each.max)}
                      <span className="text-ink-soft"> / {degrees(each.min)}</span>
                    </span>
                    {each.rainChance !== null && (
                      <span className="whitespace-nowrap text-ink-soft">
                        雨 {Math.round(each.rainChance)}%
                      </span>
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {hours.length === 0 ? (
          <p className="shrink-0 rounded-md bg-well px-4 py-6 text-center text-lg text-ink-soft">
            {label}の、時間ごとの予報は、いまは、ありません。
          </p>
        ) : (
          // relative: 中の読み上げ用の字（absolute）を、この枠の中に留める（無いと、画面の幅が広がる）
          <div className="relative shrink-0 overflow-x-auto overscroll-x-contain rounded-md border-line border-[0.09rem]">
            <table aria-label={`${label}の、時間ごとの予報`} className="w-full border-collapse">
              <tbody>
                <tr className="bg-well">
                  <th scope="row" className={ROW_HEAD}>
                    時刻
                  </th>
                  {hours.map((hour) => (
                    <th
                      key={hour.time}
                      scope="col"
                      className={cx(CELL, "font-display font-extrabold")}
                    >
                      {Number(hour.time.slice(11, 13))} 時
                    </th>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className={ROW_HEAD}>
                    天気
                  </th>
                  {hours.map((hour) => {
                    const sky = skyOf(hour.code);
                    return (
                      <td key={hour.time} className={CELL}>
                        <WeatherPicture
                          sky={sky.sky}
                          night={!hour.isDay}
                          className="mx-auto h-10"
                        />
                        <span className="sr-only">{sky.label}</span>
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <th scope="row" className={ROW_HEAD}>
                    気温
                  </th>
                  {hours.map((hour) => (
                    <td key={hour.time} className={cx(CELL, "align-bottom")}>
                      {/* 棒の高さで、上がり下がりが分かる（数字も、いつも添える） */}
                      <span className="flex h-18 flex-col items-center justify-end gap-1">
                        <span className="font-bold">{degrees(hour.temperature)}</span>
                        <span
                          aria-hidden="true"
                          className="w-6 rounded-t-sm bg-ground-deep"
                          style={{ height: `${barOf(hour.temperature, temperatures)}%` }}
                        />
                      </span>
                    </td>
                  ))}
                </tr>
                <tr className="border-line border-t-[0.09rem]">
                  <th scope="row" className={ROW_HEAD}>
                    雨の確率
                  </th>
                  {hours.map((hour) => (
                    <td
                      key={hour.time}
                      className={cx(
                        CELL,
                        hour.rainChance !== null && hour.rainChance >= 50
                          ? "font-bold"
                          : "text-ink-soft",
                      )}
                    >
                      {hour.rainChance === null ? "–" : `${Math.round(hour.rainChance)}%`}
                    </td>
                  ))}
                </tr>
                <tr className="border-line border-t-[0.09rem]">
                  <th scope="row" className={ROW_HEAD}>
                    雨の量<span className={UNIT}>（mm）</span>
                  </th>
                  {hours.map((hour) => (
                    <td
                      key={hour.time}
                      className={cx(CELL, hour.rain ? "font-bold" : "text-ink-soft")}
                    >
                      {hour.rain ? hour.rain.toFixed(1) : "–"}
                    </td>
                  ))}
                </tr>
                <tr className="border-line border-t-[0.09rem]">
                  <th scope="row" className={ROW_HEAD}>
                    風<span className={UNIT}>（m/秒）</span>
                  </th>
                  {hours.map((hour) => (
                    <td key={hour.time} className={cx(CELL, "text-ink-soft")}>
                      {hour.wind === null ? "–" : Math.round(hour.wind)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <p className="shrink-0 text-center text-base text-ink-soft">
          {sun.length > 0 && `${label}の${sun.join("・")}　`}
          Open-Meteo の予報（{agoText(Date.parse(weather.fetchedAt))}に取りました）
        </p>
      </div>
    </>
  );
}
