import type { Weather } from "@comu/shared";
import { useWeather } from "../../queries";
import { WeatherIcon } from "../../ui/icons";
import { Swap } from "../../ui/motion";
import { Spinner } from "../../ui/Spinner";
import { WeatherPicture } from "../../ui/WeatherPicture";
import { WeatherDetail } from "./WeatherDetail";
import { dayLabel, degrees, skyOf } from "./weather";
import { TILE, TileHeading, TileNote } from "./widgets";

/**
 * 天気予報。いまの天気と気温、きょうの最高・最低・雨の確率。面が高い時は、あすからの予報も出す。
 * 管理者が場所を選ぶまでは、出さない（家の外へ尋ねない）。取れない時は、そのことを言う。
 */
export function WeatherWidget({
  chosen,
  canManage,
  full = false,
}: {
  chosen: boolean;
  canManage: boolean;
  /** 広げて出している時。日を選んで、時間ごとの予報を見られる（`WeatherDetail`）。 */
  full?: boolean;
}) {
  const weather = useWeather(chosen);
  return (
    <section aria-label="天気予報" className={TILE}>
      {!chosen ? (
        <TileNote icon={<WeatherIcon />} title="天気予報は、まだ出していません">
          {canManage
            ? "「管理」の「天気・ニュース」で、場所を選ぶと出ます。"
            : "管理者が場所を選ぶと、ここに出ます。"}
        </TileNote>
      ) : weather.data ? (
        full ? (
          <WeatherDetail weather={weather.data} />
        ) : (
          <Forecast weather={weather.data} />
        )
      ) : weather.isError ? (
        <TileNote icon={<WeatherIcon />} title="いまは、天気予報を取れません">
          しばらくすると、もう一度取りに行きます。
        </TileNote>
      ) : (
        <div className="flex flex-1 items-center justify-center text-ink-soft">
          <Spinner />
          <span className="sr-only">天気予報を読み込んでいます</span>
        </div>
      )}
    </section>
  );
}

function Forecast({ weather }: { weather: Weather }) {
  const now = skyOf(weather.current.code);
  const [today, ...later] = weather.days;
  return (
    <>
      <TileHeading icon={<WeatherIcon />}>{weather.placeName}の天気</TileHeading>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-3 p-4">
        <div className="flex min-w-0 items-center justify-center gap-4">
          <WeatherPicture
            sky={now.sky}
            night={!weather.current.isDay}
            className="h-16 [@container_(min-height:15rem)]:h-20"
          />
          <div className="flex min-w-0 flex-col">
            <p className="flex items-baseline gap-2.5 font-display font-extrabold leading-none">
              <span className="text-4xl tabular-nums">
                <span className="sr-only">いまの気温 </span>
                <Swap id={degrees(weather.current.temperature)}>
                  {degrees(weather.current.temperature)}
                </Swap>
              </span>
              <span className="text-lg leading-tight">{now.label}</span>
            </p>
            {today && (
              <p className="pt-1.5 text-sm leading-snug text-ink-soft">
                最高 <b className="text-ink">{degrees(today.max)}</b>・最低{" "}
                <b className="text-ink">{degrees(today.min)}</b>
                {today.rainChance !== null && (
                  <>
                    ・雨 <b className="text-ink">{Math.round(today.rainChance)}%</b>
                  </>
                )}
              </p>
            )}
          </div>
        </div>
        {later.length > 0 && (
          <ul
            aria-label="これからの予報"
            className="hidden shrink-0 grid-cols-3 gap-2 border-line border-t-[0.09rem] pt-3 [@container_(min-height:17rem)]:grid"
          >
            {later.slice(0, 3).map((day, index) => {
              const sky = skyOf(day.code);
              return (
                <li
                  key={day.date}
                  className="flex min-w-0 flex-col items-center gap-0.5 text-center"
                >
                  <span className="font-display text-sm font-extrabold">
                    {dayLabel(day.date, index + 1)}
                  </span>
                  <WeatherPicture sky={sky.sky} className="h-10" />
                  <span className="sr-only">{sky.label}</span>
                  <span className="text-sm leading-snug tabular-nums">
                    {degrees(day.max)}
                    <span className="text-ink-soft"> / {degrees(day.min)}</span>
                  </span>
                  {day.rainChance !== null && (
                    <span className="text-sm leading-snug text-ink-soft">
                      雨 {Math.round(day.rainChance)}%
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
