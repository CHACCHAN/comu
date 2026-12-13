import { useEffect, useState } from "react";
import { useCallView, type useStartCall } from "../calls/CallProvider";
import type { Activity } from "../calls/ongoing";
import { useDevices, useRooms } from "../queries";
import { ConnectionNotice } from "../realtime/ConnectionNotice";
import { type Presence, useConnectionLost, usePresence } from "../realtime/RealtimeProvider";
import { CarLine } from "../screens/CarLine";
import { useCarStatus } from "../screens/car";
import {
  ActivityChip,
  OngoingCalls,
  SUBHEADING,
  useActivity,
  useOngoingSummary,
  WhoText,
} from "../screens/OngoingCalls";
import { cx } from "../ui/cx";
import { Dialog } from "../ui/Dialog";
import { HomeArea, HomeCellAside } from "../ui/HomeTile";
import { LineList, LineRow } from "../ui/LineList";
import { Presence as Appear, Roll } from "../ui/motion";
import { StatusLamp, StatusWord } from "../ui/Status";
import { StatusPill } from "../ui/StatusPill";
import { PageCell, PageNote } from "../ui/WebPage";

const TITLE = "いまの様子";

/** 何も起きていない時の一言。言葉の切れ目でだけ、折り返す。 */
function QuietWords() {
  return (
    <>
      <span className="inline-block">通話は</span> <span className="inline-block">ありません</span>
    </>
  );
}

// 端末の一覧の言葉は、「です・ます」（e2e が、この言葉で確かめている）
const WORDS: Record<Presence, string> = {
  online: "つながっています",
  offline: "つながっていません",
  unknown: "いまは分かりません",
};

const LAMP = { online: "lit", offline: "off", unknown: "dim" } as const;

type Row = {
  id: string;
  name: string;
  roomName: string;
  presence: Presence;
  /** 通話中・呼び出し中・放送中。何もしていなければ null。 */
  activity: Activity | null;
};

/** 渡すと、続いている通話に「参加する」が出る。 */
type Calling = ReturnType<typeof useStartCall>;

/** 家の中の端末と、いまつながっているか。つながっている端末を上に並べる。 */
function useNow(): { rows: Row[] | null; online: number; lost: boolean } {
  const rooms = useRooms().data;
  const devices = useDevices().data;
  const presenceOf = usePresence();
  const activityOf = useActivity();
  const lost = useConnectionLost();
  if (!rooms || !devices) return { rows: null, online: 0, lost };
  const rows = devices
    .map((device) => ({
      id: device.id,
      name: device.name,
      roomName: rooms.find((room) => room.id === device.roomId)?.name ?? "",
      presence: presenceOf(device.id),
      activity: activityOf(device.id),
    }))
    // 並び替えは安定なので、同じ様子の端末どうしは、元の順のまま
    .sort((a, b) => Number(b.presence === "online") - Number(a.presence === "online"));
  return { rows, online: rows.filter((row) => row.presence === "online").length, lost };
}

/**
 * 端末の行の並び（/ui の一覧と同じ `LineList`）。行は、端末の名前と、部屋・いまの様子。
 * 様子が変わると、灯りが点き（消え）、行が上（下）へ滑る。
 */
function Rows({ rows, lost }: { rows: Row[]; lost: boolean }) {
  if (rows.length === 0) return <PageNote>まだ端末がありません。</PageNote>;
  return (
    <LineList aria-label="端末">
      {rows.map((row) => (
        <LineRow
          key={row.id}
          title={row.name}
          off={row.presence !== "online"}
          detail={
            <>
              {row.roomName && <span className="text-ink-soft">{row.roomName}</span>}
              {/* サーバーに聞いている間（つながった直後）は、何も言わない */}
              {(row.presence !== "unknown" || lost) &&
                // 通話の途中の端末は、「つながっています」の代わりに、していることを言う
                (row.activity !== null ? (
                  <StatusWord id={row.activity}>
                    <ActivityChip activity={row.activity} />
                  </StatusWord>
                ) : (
                  <StatusWord id={row.presence}>
                    <StatusLamp state={LAMP[row.presence]} />
                    {WORDS[row.presence]}
                  </StatusWord>
                ))}
            </>
          }
        />
      ))}
    </LineList>
  );
}

/** つながっている台数（「2 / 4 台」）。数字は、大きく。変わる時にめくれる。 */
function Count({ online, total, lost }: { online: number; total: number; lost: boolean }) {
  return (
    <span className="flex shrink-0 items-baseline gap-1.5 text-ink">
      <span className="sr-only">
        {lost
          ? `${total} 台のうち、何台つながっているかは分かりません`
          : `${total} 台のうち ${online} 台`}
      </span>
      <span aria-hidden="true" className="flex items-baseline gap-1.5">
        {lost ? (
          <span className="text-[1.8em] leading-none">–</span>
        ) : (
          <Roll value={String(online)} className="text-[1.8em] leading-none" />
        )}
        <span className="whitespace-nowrap text-ink-soft">/ {total} 台</span>
      </span>
    </span>
  );
}

/** 通話が無い時の、静かな 1 行（灯りは消えた輪）。狭い升では、言葉の切れ目で折る。 */
function Quiet() {
  return (
    <PageNote>
      <span className="inline-flex items-center gap-[0.35em]">
        <StatusLamp state="off" />
        <span className="inline-block">通話は</span>
      </span>{" "}
      <span className="inline-block">ありません</span>
    </PageNote>
  );
}

/** 家の様子（車があるか）の行。見張っていない間は、何も出さない。字は、壁のタブレットの大きさ（2 m 離れて読める）。 */
function House() {
  if (useCarStatus() === null) return null;
  return (
    <LineList aria-label="家の様子">
      <CarLine />
    </LineList>
  );
}

/**
 * 「いまの様子」のくわしい中身（札を押して開くダイアログと、ホームで広げた面）:
 * サーバーとつながっているか・続いている通話（「参加する」）・家の中の端末の、いまの様子と台数。
 */
function NowDetail({ calling, columns = false }: { calling?: Calling; columns?: boolean }) {
  const { rows, online, lost } = useNow();
  const { first } = useOngoingSummary();
  return (
    <div
      className={cx(
        "flex flex-col gap-6",
        // 広い所では、左に通話、右に端末
        columns && "grid grid-cols-2 items-start gap-x-8",
      )}
    >
      <div className="flex flex-col gap-5">
        <ConnectionNotice />
        <OngoingCalls calling={calling} />
        {first === null && !lost && <Quiet />}
        <House />
      </div>
      {rows && (
        <section aria-label="端末の様子" className="flex flex-col">
          <DevicesHeading online={online} total={rows.length} lost={lost} />
          <Rows rows={rows} lost={lost} />
        </section>
      )}
    </div>
  );
}

/**
 * 「つながっている端末」の見出しと、台数（「2 / 4 台」）。ホームの升（台数だけ）と、くわしい中身（下に、端末の一覧）で同じ物。
 * 狭い升では、台数を、見出しの下の段に回す。
 */
function DevicesHeading({ online, total, lost }: { online: number; total: number; lost: boolean }) {
  return (
    <h3 className={cx(SUBHEADING, "flex flex-wrap items-baseline justify-between gap-x-3")}>
      {/* 狭い升でも、言葉の切れ目でだけ折る */}
      <span>
        <span className="inline-block">つながって</span>
        <span className="inline-block">いる</span>
        <span className="inline-block">端末</span>
      </span>
      <Count online={online} total={total} lost={lost} />
    </h3>
  );
}

/**
 * ホームに置く「いまの様子」の升（/ui の升 `PageCell`）。いま誰が、どことつないでいるか（「参加する」で途中から入れる）と、
 * つながっている端末の台数。サーバーとつながっていない時は、その知らせを上に出す。
 * `full`（広げた時）は、端末の 1 台ずつの様子も出す（ダイアログと同じ中身）。
 */
export function NowPanel({ calling, full = false }: { calling?: Calling; full?: boolean }) {
  const { rows, online, lost } = useNow();
  const { first } = useOngoingSummary();
  return (
    <PageCell title={TITLE} aside={<HomeCellAside more={!full} />}>
      {full ? (
        <HomeArea scroll>
          <NowDetail calling={calling} columns />
        </HomeArea>
      ) : (
        <HomeArea scroll>
          <ConnectionNotice />
          <OngoingCalls calling={calling} showHeading={false} />
          {first === null && !lost && <Quiet />}
          <House />
          {rows && rows.length > 0 && (
            <div className="mt-auto shrink-0">
              <DevicesHeading online={online} total={rows.length} lost={lost} />
            </div>
          )}
        </HomeArea>
      )}
    </PageCell>
  );
}

/**
 * 「いまの様子」の 1 行の札（部屋の画面の下の帯・スマホのホームの上）。
 * 通話があれば、息をする灯りと「キッチン と はるか」と「通話中」の札。無ければ、静かに「通話は ありません」。
 * 押すと、くわしく開く（ダイアログ「いまの様子」: 続いている通話と「参加する」・端末の様子）。
 * サーバーとつながっていない間は、札の代わりに、その知らせを出す（古い様子を見せない）。
 * 通話の画面が出たら（「参加する」で入った時など）、開いていたダイアログは閉じる。
 * `inset` は、面の中（部屋の面の下の帯）に置く時（札は、自分の縁を持たない）。
 */
export function NowPill({
  calling,
  inset,
  className,
}: {
  calling?: Calling;
  inset?: boolean;
  className?: string;
}) {
  const lost = useConnectionLost();
  const { first, more } = useOngoingSummary();
  const [open, setOpen] = useState(false);
  const inCall = useCallView().screen !== "none";
  useEffect(() => {
    if (inCall) setOpen(false);
  }, [inCall]);

  return (
    <>
      {lost ? (
        <ConnectionNotice className={className} />
      ) : (
        <StatusPill
          lit={first !== null}
          inset={inset}
          aria-haspopup="dialog"
          onClick={() => {
            calling?.clearFailure();
            setOpen(true);
          }}
          className={className}
          aside={
            first && (
              <>
                {more > 0 && <span className="text-ink-soft">ほか {more}</span>}
                <ActivityChip activity={first.activity} />
              </>
            )
          }
        >
          <span className="sr-only">{TITLE}：</span>
          {first ? <WhoText who={first.who} /> : <QuietWords />}
        </StatusPill>
      )}
      <Appear>
        {open && (
          <Dialog key="now" title={TITLE} onClose={() => setOpen(false)}>
            <NowDetail calling={calling} />
          </Dialog>
        )}
      </Appear>
    </>
  );
}
