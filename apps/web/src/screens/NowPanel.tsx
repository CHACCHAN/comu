import { useEffect, useState } from "react";
import { useCallView, type useStartCall } from "../calls/CallProvider";
import { ACTIVITY_WORDS, type Activity } from "../calls/ongoing";
import { useDevices, useRooms } from "../queries";
import { ConnectionNotice } from "../realtime/ConnectionNotice";
import { type Presence, useConnectionLost, usePresence } from "../realtime/RealtimeProvider";
import { cx } from "../ui/cx";
import { Dialog } from "../ui/Dialog";
import { ChevronRightIcon, PhoneIcon, PulseIcon } from "../ui/icons";
import { Presence as Appear, Item, Roll, Stagger, Swap } from "../ui/motion";
import { Lamp, Plate, type PlateLamp } from "../ui/Plate";
import { TILE, TileHeading } from "./home/widgets";
import {
  ActivityChip,
  LampDot,
  OngoingCalls,
  useActivity,
  useOngoingSummary,
  WhoText,
} from "./OngoingCalls";

const TITLE = "いまの様子";

/** 何も起きていない時の一言（「いまは だれも通話していません」）。言葉の切れ目でだけ、折り返す（「いませ／ん」と切らない）。 */
function QuietWords() {
  return (
    <>
      <span className="inline-block">いまは だれも</span>
      <span className="inline-block">通話していません</span>
    </>
  );
}

const WORDS: Record<Presence, string> = {
  online: "つながっています",
  offline: "つながっていません",
  unknown: "いまは分かりません",
};

const LAMP: Record<Presence, PlateLamp> = {
  online: "lit",
  offline: "unlit",
  unknown: "unknown",
};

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

/** 端末の行の並び。様子が変わると、灯りが点き（消え）、行が上（下）へ滑る。 */
function Rows({ rows, lost }: { rows: Row[]; lost: boolean }) {
  if (rows.length === 0) return <p className="text-lg text-ink-soft">まだ端末がありません。</p>;
  return (
    <Stagger as="ul" aria-label="端末" className="flex flex-col gap-1">
      {rows.map((row) => (
        <Item key={row.id} as="li" className="flex items-center gap-3.5 py-2">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-well text-2xl text-ink-soft">
            <Lamp state={LAMP[row.presence]} />
          </span>
          <span className="flex min-w-0 flex-col items-start gap-1">
            <span className="font-display text-xl font-extrabold leading-snug">{row.name}</span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-lg leading-snug text-ink-soft">
              {row.roomName && <Plate className="text-base!">{row.roomName}</Plate>}
              {/* サーバーに聞いている間（つながった直後）は、何も言わない */}
              {(row.presence !== "unknown" || lost) && (
                // 通話の途中の端末は、「つながっています」の代わりに、していることを言う
                <Swap
                  id={row.activity ?? row.presence}
                  className={cx(
                    row.activity !== null
                      ? "font-bold text-ink"
                      : row.presence === "online" && "text-ink",
                  )}
                >
                  {row.activity !== null ? ACTIVITY_WORDS[row.activity] : WORDS[row.presence]}
                </Swap>
              )}
            </span>
          </span>
        </Item>
      ))}
    </Stagger>
  );
}

/** つながっている台数（「2 / 4 台」）。数字は、変わる時にめくれる。 */
function Count({
  online,
  total,
  lost,
  className,
}: {
  online: number;
  total: number;
  lost: boolean;
  className?: string;
}) {
  return (
    <span
      className={cx("flex shrink-0 items-baseline gap-1.5 font-display font-extrabold", className)}
    >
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

/** 通話が無い時の、静かな 1 行。 */
function Quiet() {
  return (
    <p className="flex items-center gap-3 text-xl font-bold text-ink-soft">
      <LampDot off />
      <span>
        <QuietWords />
      </span>
    </p>
  );
}

/** 通話が無い時の、ホームの面の中身。まん中に、うすい電話の絵と一言。 */
function QuietPicture() {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center text-ink-soft">
      <span className="flex size-18 shrink-0 items-center justify-center rounded-full bg-well [&>svg]:size-9">
        <PhoneIcon />
      </span>
      <p className="font-display text-xl font-bold leading-snug @max-[13rem]:text-lg @max-[12rem]:text-base">
        <QuietWords />
      </p>
    </div>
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
        "flex flex-col gap-5",
        // 広い所では、左に通話、右に端末
        columns && "md:grid md:grid-cols-2 md:items-start md:gap-x-8",
      )}
    >
      <div className="flex flex-col gap-5">
        <ConnectionNotice />
        <OngoingCalls calling={calling} />
        {first === null && !lost && <Quiet />}
      </div>
      {rows && (
        <section aria-label="端末の様子" className="flex flex-col gap-2">
          <h3
            className={cx(
              "flex items-baseline justify-between gap-3 border-line border-t-[0.09rem] pt-4 font-display text-xl font-extrabold text-ink-soft",
              columns && "md:border-t-0 md:pt-0",
            )}
          >
            つながっている端末
            <Count online={online} total={rows.length} lost={lost} className="text-xl text-ink" />
          </h3>
          <Rows rows={rows} lost={lost} />
        </section>
      )}
    </div>
  );
}

/**
 * ホームに置く「いまの様子」の面。いま誰が、どことつないでいるか（「参加する」で途中から入れる）と、
 * つながっている端末の台数だけを、大きく出す。サーバーとつながっていない時は、その知らせを上に出す。
 * `full`（広げた時）は、端末の 1 台ずつの様子も出す。
 */
export function NowPanel({
  calling,
  full = false,
  className,
}: {
  calling?: Calling;
  full?: boolean;
  className?: string;
}) {
  const { rows, online, lost } = useNow();
  const { first } = useOngoingSummary();
  return (
    <section aria-label={TITLE} className={cx(TILE, className)}>
      <TileHeading icon={<PulseIcon />}>{TITLE}</TileHeading>
      {full ? (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-5">
          <NowDetail calling={calling} columns />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pt-2 pb-5">
          <ConnectionNotice />
          <OngoingCalls calling={calling} showHeading={false} breathe />
          {first === null && !lost && <QuietPicture />}
          {rows && rows.length > 0 && (
            <p className="mt-auto flex shrink-0 flex-col gap-1 border-line border-t-[0.09rem] pt-4">
              <span className="font-display text-xl font-extrabold text-ink-soft @max-[16rem]:text-lg">
                つながっている端末
              </span>
              {/* 右下の「広げる」の印に、かからないように */}
              <Count online={online} total={rows.length} lost={lost} className="pr-8 text-2xl" />
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * 「いまの様子」の 1 行の札（部屋の画面の下の帯・スマホのホームの上）。
 * 通話があれば、息をする灯りと「キッチン と はるか」と「通話中」の札。無ければ、静かに「いまは だれも通話していません」。
 * 押すと、くわしく開く（ダイアログ「いまの様子」: 続いている通話と「参加する」・端末の様子）。
 * サーバーとつながっていない間は、札の代わりに、その知らせを出す（古い様子を見せない）。
 * 通話の画面が出たら（「参加する」で入った時など）、開いていたダイアログは閉じる。
 */
export function NowPill({ calling, className }: { calling?: Calling; className?: string }) {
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
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            calling?.clearFailure();
            setOpen(true);
          }}
          className={cx(
            "pressable flex min-h-touch-lg min-w-0 items-center gap-3.5 rounded-full border-[0.09rem] border-line bg-surface py-2 pr-3 pl-6 text-left font-display shadow-ledge",
            className,
          )}
        >
          <span className="sr-only">{TITLE}：</span>
          {first ? (
            <>
              <LampDot breathe />
              <span className="line-clamp-2 min-w-0 text-xl font-extrabold leading-snug max-md:text-lg">
                <WhoText who={first.who} />
              </span>
              {more > 0 && (
                <span className="shrink-0 text-lg font-bold whitespace-nowrap text-ink-soft">
                  ほか {more}
                </span>
              )}
              <ActivityChip activity={first.activity} className="ml-auto" />
            </>
          ) : (
            <>
              <LampDot off className="text-ink-soft" />
              <span className="line-clamp-2 min-w-0 text-xl font-bold leading-snug text-ink-soft max-md:text-lg">
                <QuietWords />
              </span>
              <ChevronRightIcon className="ml-auto size-6 shrink-0 text-ink-soft" />
            </>
          )}
        </button>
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
