import type { Weather } from "@comu/shared";
import { useWeather } from "../../queries";
import { cx } from "../../ui/cx";
import {
  HOME_FIGURE,
  HOME_LABEL,
  HOME_LEAD,
  HOME_NOTE,
  HOME_TEXT,
  HomeArea,
  HomeCellAside,
} from "../../ui/HomeTile";
import { Swap } from "../../ui/motion";
import { Spinner } from "../../ui/Spinner";
import { WeatherPicture } from "../../ui/WeatherPicture";
import { PageCell, PageNote } from "../../ui/WebPage";
import { WeatherDetail } from "./WeatherDetail";
import { degrees, nearDayLabel, skyOf } from "./weather";

/** 升の見出し（ホームに置ける物の名前と同じ）。 */
const TITLE = "天気予報";

/**
 * 天気予報。いまの天気と気温、きょうの最高・最低・雨の確率。升が高い時は、あす・あさっても出す。
 * 見出しの右に、どこの天気か。管理者が天気の出どころ（Home Assistant の天気）を選ぶまでは、出さない。取れない時は、そのことを言う。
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
  const data = chosen ? weather.data : undefined;
  return (
    <PageCell title={TITLE} aside={<HomeCellAside note={data?.placeName} more={!full} />}>
      {data ? (
        full ? (
          <WeatherDetail weather={data} />
        ) : (
          <Forecast weather={data} />
        )
      ) : !chosen ? (
        <>
          <PageNote>天気予報は、まだ出していません。</PageNote>
          <PageNote>管理者が天気を選ぶと、ここに出ます。</PageNote>
        </>
      ) : weather.isError ? (
        <>
          <PageNote>いまは、天気予報を取れません。</PageNote>
          <PageNote>しばらくすると、もう一度取りに行きます。</PageNote>
        </>
      ) : (
        <HomeArea className="items-center justify-center text-ink-soft">
          <Spinner />
          <span className="sr-only">天気予報を読み込んでいます</span>
        </HomeArea>
      )}
    </PageCell>
  );
}

/**
 * ホームの天気: きょうを大きく（絵・いまの気温・天気の言葉、最高と最低・雨の確率）。
 * 升が高い時だけ、あす・あさってを添える。
 */
function Forecast({ weather }: { weather: Weather }) {
  const now = skyOf(weather.current.code);
  const [today, ...later] = weather.days;
  return (
    <HomeArea className="justify-center-safe">
      {/* 狭い升（字を大きくした時）では、絵と気温の間を詰める（気温の右の端が、升の余白に掛からない） */}
      <div className="flex min-w-0 items-center gap-2 @min-[18rem]:gap-4">
        <WeatherPicture
          sky={now.sky}
          night={!weather.current.isDay}
          className="h-18 shrink-0 [@container_(min-width:20rem)_and_(min-height:20rem)]:h-24"
        />
        <p className="flex min-w-0 flex-col gap-2">
          <span className={cx(HOME_FIGURE, "whitespace-nowrap")}>
            <span className="sr-only">いまの気温 </span>
            <Swap id={degrees(weather.current.temperature)}>
              {degrees(weather.current.temperature)}
            </Swap>
          </span>
          <span className={cx(HOME_LEAD, "truncate")}>{now.label}</span>
        </p>
      </div>
      {today && (
        <p className={cx(HOME_TEXT, "flex shrink-0 flex-wrap items-baseline gap-x-4 tabular-nums")}>
          <Range max={today.max} min={today.min} />
          {today.rainChance !== null && (
            <span className="text-ink-soft">雨 {Math.round(today.rainChance)}%</span>
          )}
        </p>
      )}
      {later.length > 0 && (
        // 升が高い時だけ（小さな升では、きょうだけにする）
        <ul
          aria-label="これからの予報"
          className="hidden shrink-0 grid-cols-2 gap-3 [@container_(min-height:27rem)]:grid"
        >
          {later.slice(0, 2).map((day, index) => {
            const sky = skyOf(day.code);
            return (
              <li key={day.date} className="flex min-w-0 flex-col items-start gap-1">
                <span className={HOME_LABEL}>{nearDayLabel(day.date, index + 1)}</span>
                <WeatherPicture sky={sky.sky} className="h-12" />
                <span className="sr-only">{sky.label}</span>
                <span className={cx(HOME_TEXT, "tabular-nums")}>
                  <Range max={day.max} min={day.min} />
                </span>
                {day.rainChance !== null && (
                  <span className={cx(HOME_NOTE, "tabular-nums")}>
                    雨 {Math.round(day.rainChance)}%
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </HomeArea>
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
