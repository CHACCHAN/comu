import type { CallKind, CallTarget, Device, Room } from "@comu/shared";
import { type FormEvent, type ReactNode, useState } from "react";
import { errorMessage } from "../messages";
import { useRoomImage } from "../queries";
import { usePresence } from "../realtime/RealtimeProvider";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { Dialog } from "../ui/Dialog";
import { CheckIcon, CloseIcon, MegaphoneIcon, PhoneIcon } from "../ui/icons";
import { Item, Roll, Stagger, Swap } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { Plate } from "../ui/Plate";
import { RoomPhoto } from "../ui/RoomPhoto";
import { RoomPicture } from "../ui/RoomPicture";
import type { useStartCall } from "./CallProvider";
import { type CallReach, callReachOf } from "./reach";

/** この画面から始めた時の、`useStartCall` の印。 */
const WHERE = "dialog";

const WHY_NOT: Record<Exclude<CallReach, "ok">, string> = {
  empty: "端末がありません",
  self: "この端末のある部屋です",
  offline: "いまは、つながりません",
  unknown: "いまは分かりません",
};

const KINDS: Array<{ kind: CallKind; title: string; detail: string; icon: ReactNode }> = [
  {
    kind: "broadcast",
    title: "放送する",
    detail: "相手の端末で、すぐに流れます",
    icon: <MegaphoneIcon className="size-9 shrink-0" />,
  },
  {
    kind: "call",
    title: "通話する",
    detail: "出た部屋と、話します",
    icon: <PhoneIcon className="size-9 shrink-0" />,
  },
];

/**
 * 選ぶ札（ラジオ・チェック）の形。選ぶと、骨組みの色の縁と台になる。本物の入力は、見えないまま、札の全部に重ねる。
 * 店のタブレットの品物の札のように、大きく、押すと少し縮む。
 */
const TILE =
  "relative isolate flex rounded-lg border-[0.15rem] transition-colors duration-150 " +
  "has-focus-visible:outline-3 has-focus-visible:outline-focus has-focus-visible:outline-offset-2";
const TILE_ON = "border-frame bg-frame-wash shadow-ledge-frame";
const TILE_OFF = "border-line-strong bg-surface shadow-ledge";
const INPUT = "absolute inset-0 z-10 size-full opacity-0";

/** 札の隅の、選んだ印。選ぶと、骨組みの色の丸に、チェックが跳ねて出る。 */
function Check({ on, className }: { on: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex size-9 shrink-0 items-center justify-center rounded-full border-[0.15rem]",
        on ? "border-frame bg-frame text-on-frame" : "border-line-strong bg-surface",
        className,
      )}
    >
      {on && <CheckIcon className="size-6 animate-pop" />}
    </span>
  );
}

/**
 * 部屋をいくつか選んで（または家じゅうへ）、放送するか、まとめて呼び出す。
 * 店のタブレットで品物を選ぶように、することと部屋を、絵の付いた札で選ぶ。
 * 選べるのは、いま呼び出せる部屋だけ。選べない部屋には、理由を出す。
 */
export function StartCallDialog({
  rooms,
  devices,
  selfDeviceId,
  calling,
  onClose,
}: {
  rooms: Room[];
  devices: Device[];
  /** この画面を出しているタブレット自身（自分は呼べない）。 */
  selfDeviceId?: string;
  calling: ReturnType<typeof useStartCall>;
  onClose: () => void;
}) {
  const presenceOf = usePresence();
  const [kind, setKind] = useState<CallKind>("broadcast");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  /** 「家じゅう」を選んだ（あとからつながった部屋にも届く）。部屋を 1 つずつ選んだ時は、その部屋だけ。 */
  const [everyone, setEveryone] = useState(false);
  const [nothingPicked, setNothingPicked] = useState(false);

  const reaches = rooms.map((room) => ({
    room,
    reach: callReachOf(
      devices.filter((device) => device.roomId === room.id),
      presenceOf,
      selfDeviceId,
    ),
  }));
  const callable = reaches.filter(({ reach }) => reach === "ok").map(({ room }) => room.id);
  // 選んだあとで、つながらなくなった部屋は、送らない
  const chosen = everyone ? callable : callable.filter((id) => picked.has(id));

  const toggle = (roomId: string, on: boolean) => {
    setNothingPicked(false);
    setEveryone(false);
    const next = new Set(chosen);
    if (on) next.add(roomId);
    else next.delete(roomId);
    setPicked(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (chosen.length === 0) {
      setNothingPicked(true);
      return;
    }
    const target: CallTarget = everyone ? { type: "all" } : { type: "rooms", roomIds: chosen };
    if (await calling.start(WHERE, { kind, target })) onClose();
  };

  const failed = calling.failure?.where === WHERE ? calling.failure.error : null;
  const detail = KINDS.find((option) => option.kind === kind)?.detail;

  return (
    <Dialog title="放送・まとめて呼ぶ" onClose={onClose}>
      <form onSubmit={submit} noValidate className="call-picker flex flex-col gap-4 md:gap-5">
        <fieldset className="flex flex-col">
          <legend className="pb-2 font-display text-xl font-extrabold">すること</legend>
          <div className="grid grid-cols-2 gap-3 md:gap-4">
            {KINDS.map((option) => {
              const on = kind === option.kind;
              return (
                <label
                  key={option.kind}
                  className={cx(
                    TILE,
                    "pressable min-h-touch-xl cursor-pointer flex-col items-center gap-2 p-3 pt-4 text-center md:min-h-touch-lg md:flex-row md:gap-4 md:py-2.5 md:text-left",
                    on ? TILE_ON : TILE_OFF,
                  )}
                >
                  <input
                    type="radio"
                    name="kind"
                    className={cx(INPUT, "cursor-pointer")}
                    checked={on}
                    onChange={() => setKind(option.kind)}
                  />
                  <span
                    aria-hidden="true"
                    className={cx(
                      "flex size-16 shrink-0 items-center justify-center rounded-full transition-colors duration-150 md:size-14",
                      on ? "bg-frame text-on-frame" : "bg-well text-ink-soft",
                    )}
                  >
                    <span key={String(on)} className={cx("inline-flex", on && "animate-hop")}>
                      {option.icon}
                    </span>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-display text-xl font-extrabold leading-snug md:text-2xl">
                      {option.title}
                    </span>
                    {/* 広い画面では、札の中に一言。狭い画面では、選んだ方の一言だけを、下に出す */}
                    <span className="text-base text-ink-soft leading-snug max-md:hidden">
                      {option.detail}
                    </span>
                  </span>
                  <Check on={on} className="absolute top-2 right-2 md:static" />
                </label>
              );
            })}
          </div>
          <p className="min-h-10 pt-2 text-base text-ink-soft md:hidden">
            <Swap id={kind}>{detail}</Swap>
          </p>
        </fieldset>

        <fieldset className="flex flex-col">
          <legend className="pb-2 font-display text-xl font-extrabold">どの部屋へ</legend>
          {callable.length === 0 ? (
            <p className="rounded-md bg-well px-4 py-3 text-lg text-ink-soft">
              いま、呼び出せる部屋がありません。
            </p>
          ) : (
            <label
              className={cx(
                TILE,
                "pressable min-h-touch-lg cursor-pointer items-center gap-3 p-2.5 pr-4 md:gap-4",
                everyone ? TILE_ON : TILE_OFF,
              )}
            >
              <input
                type="checkbox"
                className={cx(INPUT, "cursor-pointer")}
                checked={everyone}
                onChange={(event) => {
                  setNothingPicked(false);
                  setEveryone(event.target.checked);
                  setPicked(new Set());
                }}
              />
              <span
                aria-hidden="true"
                className="flex h-14 w-20 shrink-0 items-center justify-center rounded-md bg-well"
              >
                <RoomPicture name="" lit className="h-11 w-auto" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-display text-xl font-extrabold leading-snug md:text-2xl">
                  家じゅう
                </span>
                <span className="text-base text-ink-soft leading-snug">つながる部屋の全部</span>
              </span>
              <Check on={everyone} />
            </label>
          )}
          <Stagger className="grid grid-cols-2 gap-3 pt-3 sm:grid-cols-4">
            {reaches.map(({ room, reach }) => {
              const ok = reach === "ok";
              const on = chosen.includes(room.id);
              return (
                <Item key={room.id} className="flex">
                  <label
                    className={cx(
                      TILE,
                      "w-full flex-col items-start gap-2 p-2.5",
                      ok && "pressable cursor-pointer",
                      !ok
                        ? "border-line-strong border-dashed bg-transparent shadow-none"
                        : on
                          ? TILE_ON
                          : TILE_OFF,
                    )}
                  >
                    <input
                      type="checkbox"
                      className={cx(INPUT, ok && "cursor-pointer")}
                      aria-label={room.name}
                      disabled={!ok}
                      checked={on}
                      onChange={(event) => toggle(room.id, event.target.checked)}
                    />
                    <RoomTileArt room={room} ok={ok} />
                    <Plate size="lg" className={cx(!ok && "opacity-55")}>
                      {room.name}
                    </Plate>
                    {!ok && (
                      <span className="font-bold text-ink-soft text-sm leading-snug">
                        {WHY_NOT[reach]}
                      </span>
                    )}
                    {ok && <Check on={on} className="absolute top-2 right-2" />}
                  </label>
                </Item>
              );
            })}
          </Stagger>
          {nothingPicked && callable.length > 0 && (
            <p role="alert" className="animate-wiggle pt-3 text-lg font-bold text-danger">
              部屋を 1 つ以上、選んでください。
            </p>
          )}
        </fieldset>

        {failed !== null && <Notice tone="danger">{errorMessage(failed)}</Notice>}
        {/* 部屋が多くて中身を送る時も、選んだ数と「始める」は、下に付いたまま見えている（ダイアログの余白の分まで、白で覆う） */}
        {/*
          スマホでは、数と「やめる」を 1 行に、「始める」を幅いっぱいに。広い画面では、全部を 1 行に。
          ダイアログの中身の下の余白の分だけ、下へずらして付ける（付く位置は、余白の内側で決まるので、
          そのままだと余白の分だけ浮いて、部屋の札の下を隠す）
        */}
        <div className="sticky -bottom-(--pad) z-20 -mx-5 -mb-(--pad) flex flex-wrap items-center gap-3 border-line border-t-[0.09rem] bg-surface px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] [--pad:max(1.25rem,env(safe-area-inset-bottom))] sm:-mx-7 sm:flex-nowrap sm:gap-4 sm:px-7 sm:pb-5 sm:[--pad:1.75rem]">
          {/* 店のタブレットの「合計」のように、選んだ数を、いつも出しておく */}
          <p className="mr-auto flex items-baseline gap-1.5 font-display text-lg font-extrabold text-ink-soft">
            <span className="sr-only">選んだ部屋は {chosen.length} つ</span>
            <span aria-hidden="true" className="flex items-baseline gap-1.5">
              選んだ部屋
              <Roll value={String(chosen.length)} className="text-3xl leading-none text-ink" />つ
            </span>
          </p>
          <Button size="lg" onClick={onClose}>
            <CloseIcon className="size-7 shrink-0" />
            やめる
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="xl"
            shine={chosen.length > 0}
            busy={calling.pending === WHERE}
            disabled={callable.length === 0 || calling.busy}
            className="max-sm:basis-full"
          >
            {kind === "broadcast" ? (
              <MegaphoneIcon className="size-8 shrink-0" />
            ) : (
              <PhoneIcon className="size-8 shrink-0" />
            )}
            {kind === "broadcast" ? "放送を始める" : "呼び出す"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** 選ぶ部屋の絵（管理者が画像を入れた部屋は、その画像）。呼べない部屋は、薄くなる。 */
function RoomTileArt({ room, ok }: { room: Room; ok: boolean }) {
  const image = useRoomImage(room);
  return (
    <span
      aria-hidden="true"
      className={cx(
        "relative flex h-18 w-full items-center justify-center overflow-hidden rounded-md bg-well sm:h-12",
        !ok && "opacity-70",
      )}
    >
      {image === undefined ? (
        <RoomPicture
          name={room.name}
          lit={ok}
          className={cx("h-13 w-auto sm:h-10", !ok && "opacity-55")}
        />
      ) : (
        <RoomPhoto src={image} lit={ok} />
      )}
    </span>
  );
}
