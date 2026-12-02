import type { CallKind, CallTarget, Device, Room } from "@comu/shared";
import { type FormEvent, type ReactNode, useState } from "react";
import { errorMessage } from "../messages";
import { useRoomImage } from "../queries";
import { usePresence } from "../realtime/RealtimeProvider";
import { Button } from "../ui/Button";
import { ChoiceList, ChoiceRow, choiceList } from "../ui/ChoiceRow";
import { Dialog } from "../ui/Dialog";
import { DialogFooter } from "../ui/DialogFooter";
import { FieldGroup } from "../ui/FieldGroup";
import { MegaphoneIcon, PhoneIcon } from "../ui/icons";
import { Item, Roll, Stagger } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { RoomName } from "../ui/Plate";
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
    detail: "すぐに流れます",
    icon: <MegaphoneIcon className="h-[60%] w-auto" />,
  },
  {
    kind: "call",
    title: "通話する",
    detail: "出た部屋と、話します",
    icon: <PhoneIcon className="h-[60%] w-auto" />,
  },
];

/** 絵の大きさ（`ChoiceRow` の窓の高さに対する割合）。 */
const ROOM_ART = "h-[70%] w-auto";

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

  return (
    <Dialog title="放送・まとめて呼ぶ" onClose={onClose}>
      <form onSubmit={submit} noValidate className="call-picker flex flex-col gap-4 md:gap-5">
        <FieldGroup legend="すること" showLegend tone="plain">
          <ChoiceList columns={2}>
            {KINDS.map((option) => (
              <ChoiceRow
                as="div"
                key={option.kind}
                type="radio"
                group="kind"
                checked={kind === option.kind}
                onChoose={() => setKind(option.kind)}
                picture={option.icon}
                title={option.title}
                detail={option.detail}
              />
            ))}
          </ChoiceList>
        </FieldGroup>

        <FieldGroup legend="どの部屋へ" showLegend tone="plain">
          <Stagger className={choiceList(2)}>
            <Item key="all" className="sm:col-span-2">
              {callable.length === 0 ? (
                <Notice>いま、呼び出せる部屋がありません。</Notice>
              ) : (
                <ChoiceRow
                  as="div"
                  type="checkbox"
                  checked={everyone}
                  onChoose={(on) => {
                    setNothingPicked(false);
                    setEveryone(on);
                    setPicked(new Set());
                  }}
                  picture={<RoomPicture name="" lit className={ROOM_ART} />}
                  pictureOn="kiosk"
                  lit
                  title="家じゅう"
                  detail="つながる部屋の全部"
                />
              )}
            </Item>
            {reaches.map(({ room, reach }) => (
              <Item key={room.id}>
                <RoomChoice
                  room={room}
                  reach={reach}
                  checked={chosen.includes(room.id)}
                  onChange={(on) => toggle(room.id, on)}
                />
              </Item>
            ))}
          </Stagger>
        </FieldGroup>

        {nothingPicked && callable.length > 0 && (
          <Notice tone="danger">部屋を 1 つ以上、選んでください。</Notice>
        )}
        {failed !== null && <Notice tone="danger">{errorMessage(failed)}</Notice>}
        {/*
          部屋が多くて中身を送る時も、選んだ数と「始める」は、下に付いたまま見えている。
          スマホでは、数と「やめる」を 1 行に、「始める」を幅いっぱいに。広い画面では、全部を 1 行に。
        */}
        <DialogFooter>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 sm:flex-nowrap sm:gap-4">
            {/* 店のタブレットの「合計」のように、選んだ数を、いつも出しておく */}
            <p className="mr-auto flex items-baseline gap-1.5 font-display text-base font-extrabold text-ink-soft md:text-lg">
              <span className="sr-only">選んだ部屋は {chosen.length} つ</span>
              <span aria-hidden="true" className="flex items-baseline gap-1.5">
                選んだ部屋
                <Roll
                  value={String(chosen.length)}
                  className="text-2xl leading-none text-ink md:text-3xl"
                />
                つ
              </span>
            </p>
            <Button onClick={onClose}>やめる</Button>
            <Button
              type="submit"
              variant="primary"
              size="big"
              shine={chosen.length > 0}
              busy={calling.pending === WHERE}
              disabled={callable.length === 0 || calling.busy}
              className="basis-full sm:basis-auto"
            >
              {kind === "broadcast" ? <MegaphoneIcon /> : <PhoneIcon />}
              {kind === "broadcast" ? "放送を始める" : "呼び出す"}
            </Button>
          </div>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

/** 選ぶ部屋の 1 行（管理者が画像を入れた部屋は、その画像）。呼べない部屋は、形は同じまま薄くなり、訳を言う。 */
function RoomChoice({
  room,
  reach,
  checked,
  onChange,
}: {
  room: Room;
  reach: CallReach;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  const image = useRoomImage(room);
  const ok = reach === "ok";
  return (
    <ChoiceRow
      as="div"
      type="checkbox"
      label={room.name}
      checked={checked}
      onChoose={onChange}
      disabled={!ok}
      lit={ok}
      // 名前から選んだ絵は、キオスクだけ（クライアントは、管理者が入れた画像だけを出す）
      pictureOn={image === undefined ? "kiosk" : "both"}
      picture={
        image === undefined ? (
          <RoomPicture name={room.name} lit={ok} className={ROOM_ART} />
        ) : (
          <RoomPhoto src={image} lit={ok} />
        )
      }
      title={<RoomName>{room.name}</RoomName>}
      detail={ok ? undefined : WHY_NOT[reach]}
    />
  );
}
