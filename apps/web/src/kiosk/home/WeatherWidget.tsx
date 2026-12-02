import type { Weather } from "@comu/shared";
import { useWeather } from "../../queries";
import { TILE, TILE_FOOT, TileHeading, TileNote } from "../../screens/home/widgets";
import { cx } from "../../ui/cx";
import { WeatherIcon } from "../../ui/icons";
import { Swap } from "../../ui/motion";
import { Spinner } from "../../ui/Spinner";
import { WeatherPicture } from "../../ui/WeatherPicture";
import { WeatherDetail } from "./WeatherDetail";
import { degrees, nearDayLabel, skyOf } from "./weather";

/**
 * 天気予報。いまの天気と気温、きょうの最高・最低・雨の確率。面が高い時は、あす・あさっても出す。
 * 管理者が天気の出どころ（Home Assistant の天気）を選ぶまでは、出さない。取れない時は、そのことを言う。
 */
export function WeatherWidget({
  chosen,
  full = false,
}: {
  chosen: boolean;
  /** 広げて出している時。日を選んで、時間ごとの予報を見られる（`WeatherDetail`）。 */
  full?: boolean;
}) {
  const weather = useWeather(chosen);
  return (
    <section aria-label="天気予報" className={TILE}>
      {!chosen ? (
        <TileNote icon={<WeatherIcon />} title="天気予報は、まだ出していません">
          管理者が天気を選ぶと、ここに出ます。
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

/**
 * ホームの天気: きょうを大きく（絵・いまの気温・天気の言葉、最高と最低・雨の確率）。
 * 面が高い時だけ、あす・あさってを小さく添える。絵は、ゆっくり浮き沈みする。
 */
function Forecast({ weather }: { weather: Weather }) {
  const now = skyOf(weather.current.code);
  const [today, ...later] = weather.days;
  return (
    <>
      <TileHeading icon={<WeatherIcon />}>{weather.placeName}の天気</TileHeading>
      <div className="flex min-h-0 flex-1 flex-col justify-center-safe gap-4 overflow-hidden px-5 pt-1 pb-5">
        <div className="flex min-w-0 items-center gap-4">
          <span className="flex shrink-0 animate-bob">
            <WeatherPicture
              sky={now.sky}
              night={!weather.current.isDay}
              className="h-18 [@container_(min-width:17rem)_and_(min-height:15rem)]:h-24"
            />
          </span>
          <p className="flex min-w-0 flex-col font-display font-extrabold">
            <span className="whitespace-nowrap text-4xl leading-none tabular-nums [@container_(min-width:17rem)_and_(min-height:15rem)]:text-5xl">
              <span className="sr-only">いまの気温 </span>
              <Swap id={degrees(weather.current.temperature)}>
                {degrees(weather.current.temperature)}
              </Swap>
            </span>
            <span className="truncate pt-1 text-2xl leading-tight">{now.label}</span>
          </p>
        </div>
        {today && (
          <p className="flex shrink-0 flex-wrap items-baseline gap-x-4 font-display text-xl font-bold tabular-nums">
            <Range max={today.max} min={today.min} />
            {today.rainChance !== null && (
              <span className="text-ink-soft">雨 {Math.round(today.rainChance)}%</span>
            )}
          </p>
        )}
        {later.length > 0 && (
          // 面が高い時だけ（小さな面では、きょうだけにする）
          <ul
            aria-label="これからの予報"
            className={cx(
              TILE_FOOT,
              "hidden shrink-0 grid-cols-2 gap-3 [@container_(min-height:27rem)]:grid",
            )}
          >
            {later.slice(0, 2).map((day, index) => {
              const sky = skyOf(day.code);
              return (
                <li
                  key={day.date}
                  className="flex min-w-0 flex-col items-center gap-1 text-center font-display font-bold"
                >
                  <span className="text-xl font-extrabold">
                    {nearDayLabel(day.date, index + 1)}
                  </span>
                  <WeatherPicture sky={sky.sky} className="h-12" />
                  <span className="sr-only">{sky.label}</span>
                  <span className="text-xl tabular-nums">
                    <Range max={day.max} min={day.min} />
                  </span>
                  {day.rainChance !== null && (
                    <span className="text-lg text-ink-soft tabular-nums">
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

/** 「16° / 8°」。最高を濃く、最低をうすく。読み上げでは「最高」「最低」と言う。 */
function Range({ max, min }: { max: number; min: number }) {
  return (
    <span className="whitespace-nowrap">
      <span className="sr-only">最高 </span>
      {degrees(max)}
      <span className="text-ink-soft">
        {" "}
        / <span className="sr-only">最低 </span>
        {degrees(min)}
      </span>
    </span>
  );
}
