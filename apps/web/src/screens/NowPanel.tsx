import { useId, useState } from "react";
import { useDevices, useRooms } from "../queries";
import { ConnectionNotice } from "../realtime/ConnectionNotice";
import { type Presence, useConnectionLost, usePresence } from "../realtime/RealtimeProvider";
import { CARD, Panel } from "../ui/Card";
import { cx } from "../ui/cx";
import { ChevronDownIcon, PulseIcon } from "../ui/icons";
import { Presence as Appear, Item, PopIn, Roll, Stagger, Swap } from "../ui/motion";
import { Lamp } from "../ui/Plate";
import { ROOM_LAMP } from "./room-parts";

const TITLE = "いまの様子";

const WORDS: Record<Presence, string> = {
  online: "つながっています",
  offline: "つながっていません",
  unknown: "いまは分かりません",
};

type Row = { id: string; name: string; roomName: string; presence: Presence };

/** 家の中の端末と、いまつながっているか。つながっている端末を上に並べる。 */
function useNow(): { rows: Row[] | null; online: number; lost: boolean } {
  const rooms = useRooms().data;
  const devices = useDevices().data;
  const presenceOf = usePresence();
  const lost = useConnectionLost();
  if (!rooms || !devices) return { rows: null, online: 0, lost };
  const rows = devices
    .map((device) => ({
      id: device.id,
      name: device.name,
      roomName: rooms.find((room) => room.id === device.roomId)?.name ?? "",
      presence: presenceOf(device.id),
    }))
    // 並び替えは安定なので、同じ様子の端末どうしは、元の順のまま
    .sort((a, b) => Number(b.presence === "online") - Number(a.presence === "online"));
  return { rows, online: rows.filter((row) => row.presence === "online").length, lost };
}

/** 端末の行の並び。様子が変わると、灯りが点き（消え）、行が上（下）へ滑る。 */
function Rows({ rows, lost }: { rows: Row[]; lost: boolean }) {
  if (rows.length === 0)
    return <p className="px-1 py-2 text-sm text-ink-soft">まだ端末がありません。</p>;
  return (
    <Stagger as="ul" className="flex flex-col gap-1">
      {rows.map((row) => (
        <Item key={row.id} as="li" className="flex items-center gap-3 rounded-md px-1 py-1.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-well text-lg text-ink-soft">
            <Lamp state={ROOM_LAMP[row.presence]} />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="font-bold leading-snug">{row.name}</span>
            <span className="text-sm leading-snug text-ink-soft">
              {row.roomName}
              {/* サーバーに聞いている間（つながった直後）は、何も言わない */}
              {(row.presence !== "unknown" || lost) && (
                <>
                  {"　"}
                  <Swap id={row.presence} className={cx(row.presence === "online" && "text-ink")}>
                    {WORDS[row.presence]}
                  </Swap>
                </>
              )}
            </span>
          </span>
        </Item>
      ))}
    </Stagger>
  );
}

/** つながっている台数（「2 / 4 台」）。数字は、変わる時にめくれる。 */
function Count({ online, total, lost }: { online: number; total: number; lost: boolean }) {
  return (
    <span className="flex shrink-0 items-baseline gap-1 font-display font-extrabold">
      <span className="sr-only">
        {lost
          ? `${total} 台のうち、何台つながっているかは分かりません`
          : `${total} 台のうち ${online} 台`}
      </span>
      <span aria-hidden="true" className="flex items-baseline gap-1">
        {lost ? (
          <span className="text-2xl leading-none">–</span>
        ) : (
          <Roll value={String(online)} className="text-2xl leading-none" />
        )}
        <span className="text-sm opacity-80">/ {total} 台</span>
      </span>
    </span>
  );
}

/**
 * 「いまの様子」の面。どの端末がいまつながっているか・サーバーとつながっているか。
 * 広い画面（`useWide()`）で、画面の右に出したままにする（`<AppShell side>`）。通話の様子も、あとでここに足す。
 */
export function NowPanel() {
  const { rows, online, lost } = useNow();
  return (
    <Panel
      title={TITLE}
      icon={<PulseIcon />}
      className="max-h-full"
      footer={
        rows && (
          <p className="flex items-center justify-between gap-3">
            <span className="font-display text-sm font-extrabold text-ink-soft">
              つながっている端末
            </span>
            <Count online={online} total={rows.length} lost={lost} />
          </p>
        )
      }
    >
      <div className="flex max-h-full flex-col gap-3 overflow-y-auto p-4">
        <ConnectionNotice />
        {rows && <Rows rows={rows} lost={lost} />}
      </div>
    </Panel>
  );
}

/**
 * 狭い画面（スマホ。`useWide()` が false）の「いまの様子」。1 行にたたんであり、押すと端末の一覧が開く。
 * サーバーとつながっていない知らせは、たたんであっても上に出す。
 */
export function NowStrip({ className }: { className?: string }) {
  const { rows, online, lost } = useNow();
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <div className={cx("flex flex-col gap-3", className)}>
      <ConnectionNotice />
      {rows && rows.length > 0 && (
        <section className={cx(CARD, "overflow-hidden")}>
          <h2>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => setOpen(!open)}
              className="flex min-h-touch w-full items-center gap-2.5 bg-navy px-4 text-left font-display font-extrabold text-on-navy focus-visible:-outline-offset-4 focus-visible:outline-on-navy"
            >
              <PulseIcon />
              <span className="flex-1">{TITLE}</span>
              <Count online={online} total={rows.length} lost={lost} />
              <ChevronDownIcon
                className={cx(
                  "size-6 shrink-0 transition-transform duration-300 ease-spring",
                  open && "rotate-180",
                )}
              />
            </button>
          </h2>
          <Appear>
            {open && (
              <PopIn className="origin-top p-3">
                <div id={listId}>
                  <Rows rows={rows} lost={lost} />
                </div>
              </PopIn>
            )}
          </Appear>
        </section>
      )}
    </div>
  );
}
