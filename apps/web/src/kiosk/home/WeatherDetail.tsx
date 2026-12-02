import type { Weather } from "@comu/shared";
import { useId, useState } from "react";
import { agoText } from "../../time";
import { ChoiceList, ChoiceRow } from "../../ui/ChoiceRow";
import { cx } from "../../ui/cx";
import { useMinute } from "../../ui/Hero";
import {
  HOME_FIGURE,
  HOME_LEAD,
  HOME_TABLE_BAR,
  HOME_TABLE_CELL,
  HOME_TABLE_HEAD,
  HOME_TABLE_RULE,
  HOME_TABLE_TOP,
  HOME_TABLE_UNIT,
  HomeArea,
  HomeTable,
} from "../../ui/HomeTile";
import { WeatherPicture } from "../../ui/WeatherPicture";
import { PageNote } from "../../ui/WebPage";
import { barOf, clockText, dayLabel, degrees, hoursOf, japanHourKey, skyOf } from "./weather";

/**
 * 広げた天気予報。いまの天気の下に、日を選ぶ札（きょうから 4 日）と、選んだ日の、時間ごとの予報
 * （天気・気温・雨の確率・雨の量・風）を出す。きょうは、いまの時間から先だけ。横に入りきらない分は、表を横に送る。
 */
export function WeatherDetail({ weather }: { weather: Weather }) {
  const now = useMinute();
  const [picked, setPicked] = useState<string | null>(null);
  /** 日を選ぶラジオの組の名前。 */
  const group = useId();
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
    <HomeArea scroll>
      {/* いまの天気。横に余る所（横に置いたタブレット）には、日の出・日の入りと、いつ取った予報かを添える */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-8 gap-y-2">
        <div className="flex items-center gap-5">
          <WeatherPicture sky={current.sky} night={!weather.current.isDay} className="h-20" />
          <p className="flex items-baseline gap-3">
            <span className={HOME_FIGURE}>
              <span className="sr-only">いまの気温 </span>
              {degrees(weather.current.temperature)}
            </span>
            <span className={HOME_LEAD}>{current.label}</span>
          </p>
        </div>
        <div className="min-w-[16rem] flex-1 [@container_(min-width:44rem)]:text-right">
          {sun.length > 0 && <PageNote>{`${label}の${sun.join("・")}`}</PageNote>}
          <PageNote>
            Home Assistant の予報（{agoText(Date.parse(weather.fetchedAt))}に取りました）
          </PageNote>
        </div>
      </div>

      {/* 4 日が 1 段に入らない広さ（縦に置いたタブレット）では、2 段にする */}
      <div role="radiogroup" aria-label="日を選ぶ" className="shrink-0">
        <ChoiceList as="ul" columns={2} className="[@container_(min-width:44rem)]:grid-cols-4">
          {days.map((each, at) => {
            const sky = skyOf(each.code);
            const name = dayLabel(each.date, at);
            return (
              <ChoiceRow
                key={each.date}
                group={group}
                label={name}
                title={name}
                detail={
                  <span className="tabular-nums">
                    {degrees(each.max)} / {degrees(each.min)}
                    {each.rainChance !== null && `　雨 ${Math.round(each.rainChance)}%`}
                    <span className="sr-only">、{sky.label}</span>
                  </span>
                }
                picture={<WeatherPicture sky={sky.sky} className="h-[85%] w-auto" />}
                checked={at === index}
                onChoose={() => setPicked(each.date)}
              />
            );
          })}
        </ChoiceList>
      </div>

      {hours.length === 0 ? (
        <PageNote>{label}の、時間ごとの予報は、いまは、ありません。</PageNote>
      ) : (
        <HomeTable label={`${label}の、時間ごとの予報`}>
          <tr className={HOME_TABLE_TOP}>
            <th scope="row" className={HOME_TABLE_HEAD}>
              時刻
            </th>
            {hours.map((hour) => (
              <th key={hour.time} scope="col" className={cx(HOME_TABLE_CELL, "font-bold")}>
                {Number(hour.time.slice(11, 13))} 時
              </th>
            ))}
          </tr>
          <tr>
            <th scope="row" className={HOME_TABLE_HEAD}>
              天気
            </th>
            {hours.map((hour) => {
              const sky = skyOf(hour.code);
              return (
                <td key={hour.time} className={HOME_TABLE_CELL}>
                  <WeatherPicture sky={sky.sky} night={!hour.isDay} className="mx-auto h-10" />
                  <span className="sr-only">{sky.label}</span>
                </td>
              );
            })}
          </tr>
          <tr>
            <th scope="row" className={HOME_TABLE_HEAD}>
              気温
            </th>
            {hours.map((hour) => (
              <td key={hour.time} className={cx(HOME_TABLE_CELL, "align-bottom")}>
                {/* 棒の高さで、上がり下がりが分かる（数字も、いつも添える） */}
                <span className="flex h-18 flex-col items-center justify-end gap-1">
                  <span className="font-bold">{degrees(hour.temperature)}</span>
                  <span
                    aria-hidden="true"
                    className={HOME_TABLE_BAR}
                    style={{ height: `${barOf(hour.temperature, temperatures)}%` }}
                  />
                </span>
              </td>
            ))}
          </tr>
          <tr className={HOME_TABLE_RULE}>
            <th scope="row" className={HOME_TABLE_HEAD}>
              雨の確率
            </th>
            {hours.map((hour) => (
              <td
                key={hour.time}
                className={cx(
                  HOME_TABLE_CELL,
                  hour.rainChance !== null && hour.rainChance >= 50 ? "font-bold" : "text-ink-soft",
                )}
              >
                {hour.rainChance === null ? "–" : `${Math.round(hour.rainChance)}%`}
              </td>
            ))}
          </tr>
          <tr className={HOME_TABLE_RULE}>
            <th scope="row" className={HOME_TABLE_HEAD}>
              雨の量<span className={HOME_TABLE_UNIT}>（mm）</span>
            </th>
            {hours.map((hour) => (
              <td
                key={hour.time}
                className={cx(HOME_TABLE_CELL, hour.rain ? "font-bold" : "text-ink-soft")}
              >
                {hour.rain ? hour.rain.toFixed(1) : "–"}
              </td>
            ))}
          </tr>
          <tr className={HOME_TABLE_RULE}>
            <th scope="row" className={HOME_TABLE_HEAD}>
              風<span className={HOME_TABLE_UNIT}>（m/秒）</span>
            </th>
            {hours.map((hour) => (
              <td key={hour.time} className={cx(HOME_TABLE_CELL, "text-ink-soft")}>
                {hour.wind === null ? "–" : Math.round(hour.wind)}
              </td>
            ))}
          </tr>
        </HomeTable>
      )}
    </HomeArea>
  );
}
