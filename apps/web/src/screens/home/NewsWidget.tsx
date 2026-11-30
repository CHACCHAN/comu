import type { News } from "@comu/shared";
import { useEffect, useState } from "react";
import { useNews } from "../../queries";
import { agoText } from "../../time";
import { cx } from "../../ui/cx";
import { ChevronDownIcon, NewsIcon } from "../../ui/icons";
import { Swap } from "../../ui/motion";
import { Spinner } from "../../ui/Spinner";
import { TILE, TileHeading, TileNote } from "./widgets";

/** 大きく出す見出しを、次へ送る間隔。 */
const TURN_MS = 12_000;

/**
 * ニュースの見出し。1 つを大きく出し、しばらくすると次の見出しに替わる。下に、続きの見出しを 2 つまで、1 行ずつ並べる。
 * 管理者が出どころを選ぶまでは、出さない（家の外へ尋ねない）。取れない時は、そのことを言う。
 */
export function NewsWidget({
  chosen,
  canManage,
  full = false,
}: {
  chosen: boolean;
  canManage: boolean;
  /** 広げて出している時。見出しの全部を、分野で絞って読める。見出しを押すと、その出来事の中身が開く。 */
  full?: boolean;
}) {
  const news = useNews(chosen);
  return (
    <section aria-label="ニュース" className={TILE}>
      {!chosen ? (
        <TileNote icon={<NewsIcon />} title="ニュースは、まだ出していません">
          {canManage
            ? "「管理」の「天気・ニュース」で、分野を選ぶと出ます。"
            : "管理者が分野を選ぶと、ここに出ます。"}
        </TileNote>
      ) : news.data ? (
        full ? (
          <AllHeadlines news={news.data} />
        ) : (
          <Headlines news={news.data} />
        )
      ) : news.isError ? (
        <TileNote icon={<NewsIcon />} title="いまは、ニュースを取れません">
          しばらくすると、もう一度取りに行きます。
        </TileNote>
      ) : (
        <div className="flex flex-1 items-center justify-center text-ink-soft">
          <Spinner />
          <span className="sr-only">ニュースを読み込んでいます</span>
        </div>
      )}
    </section>
  );
}

function Headlines({ news }: { news: News }) {
  const [turn, setTurn] = useState(0);
  const count = news.items.length;
  useEffect(() => {
    if (count < 2) return;
    const timer = window.setInterval(() => setTurn((current) => current + 1), TURN_MS);
    return () => window.clearInterval(timer);
  }, [count]);

  // 大きく出す 1 つと、その続き（最後まで行ったら、頭に戻る）
  const from = count === 0 ? 0 : turn % count;
  const [lead, ...rest] = [...news.items.slice(from), ...news.items.slice(0, from)];
  if (lead === undefined) return null;

  return (
    <>
      <TileHeading icon={<NewsIcon />} aside={news.sourceName}>
        ニュース
      </TileHeading>
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 pt-2 pb-5">
        <Swap id={lead.title} className="block! shrink-0">
          <p className="line-clamp-2 font-display text-2xl font-extrabold leading-snug [@container_(min-height:20rem)]:line-clamp-3">
            {lead.title}
          </p>
          <p className="truncate pt-1 text-lg text-ink-soft">{byline(lead)}</p>
        </Swap>
        {rest.length > 0 && (
          // 続きは 2 つまで（順に、上へ回ってくる）
          // 面が低い時は、1 つだけ（もっと低ければ、出さない）
          <ul
            aria-label="続きの見出し"
            className="hidden min-h-0 flex-1 flex-col gap-1.5 overflow-hidden border-line border-t-[0.09rem] pt-3 [@container_(min-height:15rem)]:flex"
          >
            {rest.slice(0, 2).map((item, index) => (
              <li
                key={item.title}
                className={cx(
                  "shrink-0 items-baseline gap-2.5 text-xl leading-snug",
                  index === 0 ? "flex" : "hidden [@container_(min-height:19rem)]:flex",
                )}
              >
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 -translate-y-1 rounded-full bg-line-strong"
                />
                <span className="min-w-0 truncate">{item.title}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/**
 * 広げた時: 見出しの全部を並べる。上の札で、分野を絞れる。
 * 見出しを押すと、その下に、中身が開く（1 度に 1 つ）: いつの記事かと、同じ出来事を、ほかの所が伝えた見出し。
 * Google ニュースの一覧には、記事の説明の文も画像も無い。記事のページは、開かない（壁のタブレットで、外のページは開かない）。
 */
function AllHeadlines({ news }: { news: News }) {
  const topics = [...new Set(news.items.map((item) => item.topic))];
  const [topic, setTopic] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  // 選んでいた分野が、取り直して無くなった時は、全部に戻す
  const chosen = topic !== null && topics.includes(topic) ? topic : null;
  const items = chosen === null ? news.items : news.items.filter((item) => item.topic === chosen);
  return (
    <>
      <TileHeading icon={<NewsIcon />} aside={news.sourceName}>
        ニュース
      </TileHeading>
      {topics.length > 1 && (
        // biome-ignore lint/a11y/useSemanticElements: 札の並び。fieldset の枠や legend は要らない
        <div
          role="group"
          aria-label="分野で絞る"
          className="flex shrink-0 flex-wrap gap-2 px-5 pt-3"
        >
          {[null, ...topics].map((choice) => (
            <button
              key={choice ?? "all"}
              type="button"
              aria-pressed={choice === chosen}
              onClick={() => setTopic(choice)}
              className={cx(
                "pressable inline-flex min-h-touch items-center rounded-full border-[0.12rem] px-5 font-display text-lg font-extrabold transition-colors duration-150",
                choice === chosen
                  ? "border-frame-deep bg-frame text-on-frame"
                  : "border-line-strong bg-surface text-ink",
              )}
            >
              {choice ?? "すべて"}
            </button>
          ))}
        </div>
      )}
      <ul
        aria-label="見出し"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 py-2"
      >
        {items.map((item) => {
          const open = item.title === opened;
          const related = item.related ?? [];
          return (
            <li key={item.title} className="border-line border-b-[0.09rem] last:border-b-0">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpened(open ? null : item.title)}
                className="flex min-h-touch w-full items-center gap-3 py-3 text-left"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-display text-xl font-extrabold leading-snug">
                    {item.title}
                  </span>
                  <span className="text-lg leading-snug text-ink-soft">{byline(item)}</span>
                </span>
                <ChevronDownIcon
                  className={cx(
                    "shrink-0 text-ink-soft transition-transform duration-200",
                    open && "rotate-180",
                  )}
                />
              </button>
              {open && (
                <div className="mb-3 flex animate-rise flex-col gap-2 rounded-md bg-well p-4 text-lg">
                  {item.publishedAt !== null && (
                    <p className="text-ink-soft">
                      {dateTimeText(item.publishedAt)}
                      {item.source !== null && `・${item.source}`}
                    </p>
                  )}
                  {related.length > 0 ? (
                    <>
                      <p className="font-display font-extrabold">
                        同じ出来事を、ほかの所は、こう伝えています
                      </p>
                      <ul aria-label="ほかの所の見出し" className="flex flex-col gap-2">
                        {related.map((other) => (
                          <li key={other.title} className="flex items-baseline gap-2 leading-snug">
                            <span
                              aria-hidden="true"
                              className="size-2 shrink-0 -translate-y-0.5 rounded-full bg-line-strong"
                            />
                            <span className="min-w-0">
                              {other.title}
                              {other.source !== null && (
                                <span className="text-ink-soft">（{other.source}）</span>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p>この見出しについて、ほかに届いている事は、ありません。</p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** 「11 月 28 日 22:39」。 */
function dateTimeText(iso: string): string {
  const when = new Date(iso);
  const minutes = String(when.getMinutes()).padStart(2, "0");
  return `${when.getMonth() + 1} 月 ${when.getDate()} 日 ${when.getHours()}:${minutes}`;
}

/** 見出しの下の 1 行: 書いた所と、いつの記事か。 */
function byline(item: News["items"][number]): string {
  const when = item.publishedAt === null ? null : agoText(Date.parse(item.publishedAt));
  return [item.topic, item.source, when].filter((part) => part !== null).join("・");
}
