import type { News } from "@comu/shared";
import { useEffect, useState } from "react";
import { useNews } from "../../queries";
import { agoText } from "../../time";
import { Button } from "../../ui/Button";
import { cx } from "../../ui/cx";
import { HOME_LEAD, HOME_NOTE, HomeArea, HomeCellAside } from "../../ui/HomeTile";
import { ChevronDownIcon } from "../../ui/icons";
import { LineList, LineRow } from "../../ui/LineList";
import { Swap } from "../../ui/motion";
import { Segmented } from "../../ui/Segmented";
import { Spinner } from "../../ui/Spinner";
import { PageCell, PageNote } from "../../ui/WebPage";

/** 大きく出す見出しを、次へ送る間隔。 */
const TURN_MS = 12_000;

/** 升の見出し（ホームに置ける物の名前と同じ）。 */
const TITLE = "ニュース";

/** 分野の札の「すべて」。 */
const ALL = "";

/**
 * ニュースの見出し。1 つを大きく出し、しばらくすると次の見出しに替わる。下に、続きの見出しを 2 つまで、1 行ずつ並べる。
 * 見出しは、Home Assistant のフィード（feedreader）が届けた物を、api が覚えてある物。管理者がフィードを選ぶまでは、出さない。
 * まだ 1 つも届いていない時・取れない時は、そのことを言う。
 */
export function NewsWidget({
  chosen,
  full = false,
}: {
  chosen: boolean;
  /** 広げて出している時。見出しの全部を、分野で絞って読める。見出しの「くわしく」で、その出来事の中身が開く。 */
  full?: boolean;
}) {
  const news = useNews(chosen);
  const data = chosen ? news.data : undefined;
  return (
    <PageCell
      title={TITLE}
      // 出どころ（Home Assistant）は、広げた時だけ
      aside={<HomeCellAside note={full ? data?.sourceName : undefined} more={!full} />}
    >
      {data && data.items.length > 0 ? (
        full ? (
          <AllHeadlines news={data} />
        ) : (
          <Headlines news={data} />
        )
      ) : !chosen ? (
        <>
          <PageNote>ニュースは、まだ出していません。</PageNote>
          <PageNote>管理者がニュースを選ぶと、ここに出ます。</PageNote>
        </>
      ) : data ? (
        <>
          <PageNote>見出しは、まだ届いていません。</PageNote>
          <PageNote>新しい記事が届くと、ここに出ます。</PageNote>
        </>
      ) : news.isError ? (
        <>
          <PageNote>いまは、ニュースを取れません。</PageNote>
          <PageNote>しばらくすると、もう一度取りに行きます。</PageNote>
        </>
      ) : (
        <HomeArea className="items-center justify-center text-ink-soft">
          <Spinner />
          <span className="sr-only">ニュースを読み込んでいます</span>
        </HomeArea>
      )}
    </PageCell>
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
    <HomeArea>
      <Swap id={lead.title} className="block! shrink-0">
        {/* 行の長さをそろえる（終わりの 1〜2 字だけが、次の行に落ちない） */}
        <p className={cx(HOME_LEAD, "line-clamp-2 text-balance")}>{lead.title}</p>
        <p className={cx(HOME_NOTE, "truncate pt-1")}>{byline(lead)}</p>
      </Swap>
      {rest.length > 0 && (
        // 続きは 2 つまで（順に、上へ回ってくる）。升が低い時は 1 つだけ（もっと低ければ、出さない）。
        // 行は、替わっても動かさない（並びの出入りの動きは、壁の上では、うるさい）
        <div className="hidden shrink-0 [@container_(min-height:17rem)]:block">
          <LineList
            dense
            aria-label="続きの見出し"
            // 2 つ目は、升が高い時だけ
            className="[@container_(max-height:21.5rem)]:[&>li+li]:hidden"
          >
            {rest.slice(0, 2).map((item, index) => (
              <LineRow
                // biome-ignore lint/suspicious/noArrayIndexKey: 1 行目・2 行目の場所ごとに、中の見出しだけを入れ替える
                key={index}
                // 1 行に収める（入らない分は「…」）
                title={<span className="block truncate">{item.title}</span>}
              />
            ))}
          </LineList>
        </div>
      )}
    </HomeArea>
  );
}

/**
 * 広げた時: 見出しの全部を、/ui と同じ一覧（`LineList`）に並べる。上の切り替えで、分野を絞れる。
 * 見出しの「くわしく」で、その下に、中身が開く（1 度に 1 つ）: いつの記事かと、同じ出来事を、ほかの所が伝えた見出し
 * （Google ニュースのフィードが、記事の説明に並べている物）。記事のページは、開かない（壁のタブレットで、外のページは開かない）。
 */
function AllHeadlines({ news }: { news: News }) {
  const topics = [...new Set(news.items.map((item) => item.topic))];
  const [topic, setTopic] = useState(ALL);
  const [opened, setOpened] = useState<string | null>(null);
  // 選んでいた分野が、取り直して無くなった時は、全部に戻す
  const chosen = topics.includes(topic) ? topic : ALL;
  const items = chosen === ALL ? news.items : news.items.filter((item) => item.topic === chosen);
  return (
    <HomeArea scroll>
      {topics.length > 1 && (
        <Segmented
          label="分野で絞る"
          options={[
            { value: ALL, label: "すべて" },
            ...topics.map((each) => ({ value: each, label: each })),
          ]}
          value={chosen}
          onChange={setTopic}
        />
      )}
      <LineList aria-label="見出し" className="shrink-0">
        {items.map((item) => {
          const open = item.title === opened;
          const related = item.related ?? [];
          return (
            <LineRow
              key={item.title}
              title={item.title}
              detail={byline(item)}
              action={
                <Button
                  variant="quiet"
                  aria-expanded={open}
                  aria-label={`「${item.title}」を、くわしく`}
                  onClick={() => setOpened(open ? null : item.title)}
                >
                  {open ? "とじる" : "くわしく"}
                  <ChevronDownIcon
                    className={cx("size-6 shrink-0 transition-transform", open && "rotate-180")}
                  />
                </Button>
              }
              note={
                open && (
                  <div className="flex flex-col gap-2">
                    {item.publishedAt !== null && (
                      <PageNote>
                        {dateTimeText(item.publishedAt)}
                        {item.source !== null && `・${item.source}`}
                      </PageNote>
                    )}
                    {related.length > 0 ? (
                      <>
                        <p>同じ出来事を、ほかの所は、こう伝えています。</p>
                        <ul aria-label="ほかの所の見出し" className="flex flex-col gap-2">
                          {related.map((other) => (
                            <li key={other.title}>
                              {other.title}
                              {other.source !== null && (
                                <span className="text-ink-soft">（{other.source}）</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <p>この見出しについて、ほかに届いている事は、ありません。</p>
                    )}
                  </div>
                )
              }
            />
          );
        })}
      </LineList>
    </HomeArea>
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
