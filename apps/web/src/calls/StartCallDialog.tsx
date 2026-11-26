import type { CallKind, CallTarget, Device, Room } from "@comu/shared";
import { type FormEvent, type ReactNode, useState } from "react";
import { errorMessage } from "../messages";
import { useRoomImage } from "../queries";
import { usePresence } from "../realtime/RealtimeProvider";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { Dialog, DialogActions } from "../ui/Dialog";
import { CheckIcon, MegaphoneIcon, PhoneIcon } from "../ui/icons";
import { Roll, Swap } from "../ui/motion";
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
    detail: "こちらの声と映像を流します。相手の端末で、すぐに流れます。",
    icon: <MegaphoneIcon className="size-8 shrink-0" />,
  },
  {
    kind: "call",
    title: "通話する",
    detail: "呼び出し音を鳴らし、出た部屋と、おたがいに話します。",
    icon: <PhoneIcon className="size-8 shrink-0" />,
  },
];

/** 選ぶ札（ラジオ・チェック）の形。選ぶと、青い縁と青い台になる。本物の入力は、見えないまま、札の全部に重ねる。 */
const TILE =
  "relative isolate flex rounded-md border-[0.12rem] transition-colors duration-150 " +
  "has-focus-visible:outline-3 has-focus-visible:outline-focus has-focus-visible:outline-offset-2";
const TILE_ON = "border-blue bg-blue-wash shadow-ledge-blue";
const TILE_OFF = "border-line-strong bg-surface shadow-ledge";
const INPUT = "absolute inset-0 z-10 size-full opacity-0";

/** 札の隅の、選んだ印。選ぶと、青い丸にチェックが跳ねて出る。 */
function Check({ on, className }: { on: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex size-7 shrink-0 items-center justify-center rounded-full border-[0.12rem]",
        on ? "border-blue bg-blue text-on-blue" : "border-line-strong bg-surface",
        className,
      )}
    >
      {on && <CheckIcon className="size-5 animate-pop" />}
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
      <form onSubmit={submit} noValidate className="call-picker flex flex-col gap-5 sm:gap-6">
        <fieldset className="flex flex-col">
          <legend className="pb-2 font-display font-extrabold">すること</legend>
          <div className="grid grid-cols-2 gap-3">
            {KINDS.map((option) => {
              const on = kind === option.kind;
              return (
                <label
                  key={option.kind}
                  className={cx(
                    TILE,
                    "pressable min-h-touch-lg cursor-pointer flex-col items-center gap-2 p-3 text-center sm:flex-row sm:items-center sm:gap-4 sm:p-4 sm:text-left",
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
                      "flex size-14 shrink-0 items-center justify-center rounded-full transition-colors duration-150",
                      on ? "bg-blue text-on-blue" : "bg-well text-ink-soft",
                    )}
                  >
                    {option.icon}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-display text-lg font-extrabold leading-snug">
                      {option.title}
                    </span>
                    {/* 広い画面では、札の中に説明を書く。狭い画面では、選んだ方の説明だけを、下に出す */}
                    <span className="text-sm text-ink-soft max-sm:hidden">{option.detail}</span>
                  </span>
                  <Check on={on} className="absolute top-2 right-2 sm:static" />
                </label>
              );
            })}
          </div>
          <p className="min-h-12 pt-2 text-sm text-ink-soft sm:hidden">
            <Swap id={kind}>{detail}</Swap>
          </p>
        </fieldset>

        <fieldset className="flex flex-col">
          <legend className="pb-2 font-display font-extrabold">どの部屋へ</legend>
          {callable.length === 0 ? (
            <p className="rounded-md bg-well px-4 py-3 text-ink-soft">
              いま、呼び出せる部屋がありません。
            </p>
          ) : (
            <label
              className={cx(
                TILE,
                "pressable min-h-touch-lg cursor-pointer items-center gap-3 p-2.5 pr-4 sm:gap-4",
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
                className="flex h-14 w-18 shrink-0 items-center justify-center rounded-sm bg-sun-wash"
              >
                <RoomPicture name="" lit className="h-11 w-auto" />
              </span>
              <span className="min-w-0 flex-1 font-display text-lg font-extrabold leading-snug">
                家じゅう
                <span className="inline-block font-sans text-base font-normal text-ink-soft">
                  （つながる部屋の全部）
                </span>
              </span>
              <Check on={everyone} />
            </label>
          )}
          <div className="grid grid-cols-2 gap-3 pt-3 sm:grid-cols-4">
            {reaches.map(({ room, reach }) => {
              const ok = reach === "ok";
              const on = chosen.includes(room.id);
              return (
                <label
                  key={room.id}
                  className={cx(
                    TILE,
                    "flex-col items-start gap-2 p-2.5",
                    ok && "pressable cursor-pointer",
                    !ok ? "border-line border-dashed bg-well" : on ? TILE_ON : TILE_OFF,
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
                  <Plate className={cx(!ok && "opacity-55")}>{room.name}</Plate>
                  {!ok && (
                    <span className="text-sm leading-snug text-ink-soft">{WHY_NOT[reach]}</span>
                  )}
                  {ok && <Check on={on} className="absolute top-1.5 right-1.5" />}
                </label>
              );
            })}
          </div>
          {nothingPicked && callable.length > 0 && (
            <p role="alert" className="animate-pop pt-3 text-sm font-bold text-danger">
              部屋を 1 つ以上、選んでください。
            </p>
          )}
        </fieldset>

        {failed !== null && <Notice tone="danger">{errorMessage(failed)}</Notice>}
        {/* 部屋が多くて中身を送る時も、選んだ数と「始める」は、下に付いたまま見えている（ダイアログの余白の分まで、白で覆う） */}
        <div className="sticky bottom-0 z-20 -mx-5 -mb-5 flex flex-col gap-3 border-line border-t-[0.09rem] bg-surface px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:-mx-7 sm:-mb-7 sm:flex-row sm:items-center sm:justify-between sm:px-7 sm:pb-5">
          {/* 店のタブレットの「合計」のように、選んだ数を、いつも出しておく */}
          <p className="flex items-baseline gap-1.5 font-display font-extrabold text-ink-soft">
            <span className="sr-only">選んだ部屋は {chosen.length} つ</span>
            <span aria-hidden="true" className="flex items-baseline gap-1.5">
              選んだ部屋
              <Roll value={String(chosen.length)} className="text-2xl leading-none text-ink" />つ
            </span>
          </p>
          <DialogActions>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              busy={calling.pending === WHERE}
              disabled={callable.length === 0 || calling.busy}
            >
              {kind === "broadcast" ? (
                <MegaphoneIcon className="size-7 shrink-0" />
              ) : (
                <PhoneIcon className="size-7 shrink-0" />
              )}
              {kind === "broadcast" ? "放送を始める" : "呼び出す"}
            </Button>
            <Button size="lg" onClick={onClose}>
              やめる
            </Button>
          </DialogActions>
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
        "relative flex h-14 w-full items-center justify-center overflow-hidden rounded-sm",
        ok ? "bg-sun-wash" : "bg-surface",
      )}
    >
      {image === undefined ? (
        <RoomPicture name={room.name} lit={ok} className={cx("h-11 w-auto", !ok && "opacity-55")} />
      ) : (
        <RoomPhoto src={image} lit={ok} />
      )}
    </span>
  );
}
