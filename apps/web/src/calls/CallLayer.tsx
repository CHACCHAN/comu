import { useEffect, useId, useRef, useState } from "react";
import { messageForCode } from "../messages";
import { useMe } from "../queries";
import { Button } from "../ui/Button";
import { CARD } from "../ui/Card";
import { cx } from "../ui/cx";
import { AlertIcon, CameraIcon, MicIcon, PhoneDownIcon, PhoneIcon } from "../ui/icons";
import { Spinner } from "../ui/Spinner";
import { useCallActions, useCallView, useMedia } from "./CallProvider";
import {
  AutoAnswered,
  Band,
  BandIcon,
  BandLabel,
  CallTimer,
  callerOf,
  Dock,
  ICON,
  InputToggles,
  MediaNotices,
  namesOf,
  OnAir,
  Party,
  RemoteAudio,
  RemoteTile,
  RingCountdown,
  SelfTile,
  Stage,
  Who,
} from "./call-parts";
import { BellIcon, Dish } from "./call-pictures";
import { type CallView, NOTE_MS } from "./controller";
import type { MediaSession } from "./media";

type Shown = Exclude<CallView, { screen: "none" }>;
type Live = Extract<Shown, { session: MediaSession }>;

/** 出た時の動き（帯が降りる・下の帯が上がる）が終わるまでの長さ。 */
const ENTER_MS = 700;

/**
 * 通話の画面。どの画面の上にも、全画面で出る（呼び出し・通話中・放送・終わった知らせ）。
 * 上の帯（いま何が起きているか）・中身（誰と）・下の帯（できること）の 3 つの段で、ホームと同じ並びにする。
 * 壁のタブレットでは、部屋の向こうからでも分かるように、名札と押す所を大きくする。
 */
export function CallLayer() {
  const view = useCallView();
  if (view.screen === "none") return null;
  return <Layer view={view} />;
}

function Layer({ view }: { view: Shown }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // 壁のタブレットか（押す所を大きくする）
  const wall = useMe().data?.kind === "device";
  // 出た直後だけ、帯と下の帯を動かす（場面が変わるたびには、動かさない）
  const [entering, setEntering] = useState(true);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // 最初から「出る」などに印（フォーカスの枠）が付いていると、選んであるように見えるので、画面そのものに置く
    dialog.focus();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setEntering(false), ENTER_MS);
    return () => clearTimeout(timer);
  }, []);

  // 人が出るのを待たずに始まった物（放送・自動で出た通話）は、画面の縁に灯りの色を回す（離れていても分かる）
  const unasked = view.screen === "listening" || ("auto" in view && view.auto);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      tabIndex={-1}
      data-entering={entering || undefined}
      // 通話は、Esc や戻るボタンでは閉じない（切る・出ないを、はっきり押してもらう）
      onCancel={(event) => event.preventDefault()}
      onClose={(event) => event.currentTarget.showModal()}
      className={cx(
        "call-ground fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none animate-fade overflow-y-auto text-ink outline-none",
        unasked && "border-[0.5rem] border-lamp",
      )}
    >
      <div className="flex min-h-full flex-col">
        {view.screen === "ended" && <Ended view={view} titleId={titleId} />}
        {view.screen === "incoming" && <Incoming view={view} titleId={titleId} wall={wall} />}
        {view.screen === "joining" && <Joining view={view} titleId={titleId} />}
        {view.screen === "outgoing" && <Outgoing view={view} titleId={titleId} wall={wall} />}
        {view.screen === "talking" && <Talking view={view} titleId={titleId} wall={wall} />}
        {view.screen === "broadcasting" && (
          <Broadcasting view={view} titleId={titleId} wall={wall} />
        )}
        {view.screen === "listening" && <Listening view={view} titleId={titleId} wall={wall} />}
      </div>
    </dialog>
  );
}

// --- 画面 ---

/**
 * 呼び出されている。誰から（どの部屋から）かを、皿と名札で大きく出し、「出る」「出ない」を選ぶ。
 * 皿の後ろで輪が広がり、帯の鈴がふるえ、帯の下で残り時間の棒が縮む。
 */
function Incoming({
  view,
  titleId,
  wall,
}: {
  view: Extract<Shown, { screen: "incoming" }>;
  titleId: string;
  wall: boolean;
}) {
  const { answer, decline } = useCallActions();
  const caller = callerOf(view.call);
  const others = view.call.participants.filter(
    (p) => p.role === "callee" && p.id !== view.self.id && p.roomId !== view.self.roomId,
  );
  const size = wall ? "xl" : "lg";
  // 「出る」「出ない」は、ほかのどのボタンよりも大きくする（壁のタブレットでは、手を伸ばして押す）
  const big = wall
    ? "min-h-28! px-10! text-3xl! [--depth:0.55rem]!"
    : "min-h-20! text-2xl! [--depth:0.4rem]!";

  return (
    <>
      <Band fuse={view.call} aside={<RingCountdown call={view.call} />}>
        <BandLabel icon={<BellIcon className="call-bell size-7 shrink-0" />}>呼び出し</BandLabel>
      </Band>
      <Stage className="items-center justify-center gap-5 text-center lg:gap-6">
        <Dish
          room={caller?.roomName ?? null}
          roomId={caller?.roomId}
          size="hero"
          waves
          className="animate-pop"
        />
        {/* 皿の輪より手前に出す */}
        <div className="relative flex flex-col items-center gap-2">
          <h2 id={titleId} className="flex flex-col items-center gap-3 lg:gap-4">
            <Who participant={caller} />
            <span className="font-display text-2xl font-extrabold lg:text-3xl">
              から、呼び出しです
            </span>
          </h2>
          {caller?.roomName && <p className="text-lg text-ink-soft">{caller.name}</p>}
          {others.length > 0 && (
            <p className="text-ink-soft">{namesOf(others).join("・")}も、呼び出されています。</p>
          )}
        </div>
        {view.problem && (
          <p
            role="alert"
            className="flex max-w-xl animate-pop items-center gap-3 rounded-md border-[0.09rem] border-danger/40 bg-danger-wash px-4 py-3 text-left"
          >
            <AlertIcon className="size-6 shrink-0 text-danger" />
            {messageForCode(view.problem)}
          </p>
        )}
      </Stage>
      <Dock className="max-w-5xl! sm:flex-row-reverse!">
        <Button variant="answer" size={size} className={cx("sm:flex-[1.4]", big)} onClick={answer}>
          <PhoneIcon className={cx("call-bell", wall ? "size-11 shrink-0" : ICON.xl)} />
          出る
        </Button>
        <Button
          variant="hangup"
          size={size}
          className={cx("sm:flex-1", wall && big)}
          onClick={decline}
        >
          <PhoneDownIcon className={wall ? "size-11 shrink-0" : ICON[size]} />
          出ない
        </Button>
      </Dock>
    </>
  );
}

/**
 * 出ている途中（つないでいる）。相手の皿と、こちらの皿の間を、声の点が流れる。
 * ひとりでに出た時は、そのことも、大きく出す。
 */
function Joining({
  view,
  titleId,
}: {
  view: Extract<Shown, { screen: "joining" }>;
  titleId: string;
}) {
  const broadcast = view.call.kind === "broadcast";
  const caller = callerOf(view.call);
  return (
    <>
      <Band tone={broadcast ? "lamp" : "navy"}>
        {broadcast ? (
          <OnAir />
        ) : (
          <BandLabel icon={<BellIcon className="size-7 shrink-0" />}>呼び出し</BandLabel>
        )}
      </Band>
      <Stage className="items-center justify-center gap-6 text-center">
        <div aria-hidden="true" className="flex items-center gap-3 sm:gap-5">
          <Dish room={caller?.roomName ?? null} roomId={caller?.roomId} size="duo" />
          <span className="call-belt call-belt-row" />
          <Dish room={view.self.roomName} roomId={view.self.roomId} size="duo" />
        </div>
        <h2 id={titleId} className="flex flex-col items-center gap-4">
          <Who participant={caller} />
          <span className="flex items-center gap-3 font-display text-2xl font-extrabold">
            <Spinner />
            {broadcast ? "からの放送を、つないでいます" : "と、つないでいます"}
          </span>
        </h2>
        {view.auto && !broadcast && (
          <div className="w-full max-w-2xl text-left">
            <AutoAnswered />
          </div>
        )}
      </Stage>
    </>
  );
}

/**
 * 相手を呼び出している（かけた側）。こちらの映り方から、相手の皿へ、声の点が流れ続ける。
 * 部屋をいくつも呼んだ時は、部屋ごとの様子（呼び出しています → 出られません）が、その場で変わる。
 */
function Outgoing({ view, titleId, wall }: { view: Live; titleId: string; wall: boolean }) {
  const { hangUp } = useCallActions();
  const media = useMedia(view.session);
  const callees = view.call.participants.filter((p) => p.role === "callee");
  const rooms = namesOf(callees);
  const size = wall ? "xl" : "lg";
  return (
    <>
      <Band fuse={view.call} aside={<RingCountdown call={view.call} />}>
        <BandLabel icon={<PhoneIcon className="call-bell size-6 shrink-0" />}>呼び出し中</BandLabel>
      </Band>
      {/* 狭い画面では、上に相手・下にこちら（点は下から上へ）。広い画面では、左にこちら・右に相手（点は左から右へ） */}
      <Stage className="items-center justify-center gap-3 lg:flex-row-reverse lg:gap-8">
        <div
          className={cx(
            "flex w-full min-w-0 flex-col items-center gap-4 text-center",
            rooms.length === 1 ? "lg:w-auto lg:min-w-80" : "lg:w-[36rem] lg:shrink",
          )}
        >
          {rooms.length === 1 ? (
            <>
              <Dish
                room={callees[0]?.roomName ?? null}
                roomId={callees[0]?.roomId}
                size="lg"
                waves
                className="animate-pop"
              />
              {/* 呼び出される側の画面（「キッチン から、呼び出しです」）と、対になる言い方 */}
              <h2 id={titleId} className="relative flex flex-col items-center gap-3">
                <Who participant={callees[0]} />
                <span className="font-display text-2xl font-extrabold lg:text-3xl">
                  を、呼び出しています
                </span>
              </h2>
            </>
          ) : (
            <>
              <h2 id={titleId} className="font-display text-2xl font-extrabold lg:text-3xl">
                {rooms.length} つの部屋を、呼び出しています
              </h2>
              <Party call={view.call} self={view.self} layout="dishes" />
            </>
          )}
          <MediaNotices media={media} session={view.session} auto={false} />
        </div>
        <span aria-hidden="true" className="call-belt" />
        <SelfTile
          media={media}
          className="relative aspect-[4/3] w-[min(13rem,100%)] shrink-0 sm:w-80 lg:w-[min(26rem,34vw)]"
        />
      </Stage>
      <Dock>
        <InputToggles media={media} session={view.session} size={size} />
        <Button variant="hangup" size={size} className="sm:min-w-56" onClick={hangUp}>
          <PhoneDownIcon className={ICON[size]} />
          やめる
        </Button>
      </Dock>
    </>
  );
}

/**
 * 通話中。相手の映像を大きく、自分の映り方を小さく出す。
 * 広い画面では、右に面を取り、こちらの映り方と、まだ出ていない部屋を置く。狭い画面では、こちらを映像の隅に重ねる。
 */
function Talking({ view, titleId, wall }: { view: Live; titleId: string; wall: boolean }) {
  const { hangUp } = useCallActions();
  const media = useMedia(view.session);
  const others = view.call.participants.filter((p) => p.id !== view.self.id);
  const joined = others.filter((p) => p.state === "joined");
  const rest = others.filter((p) => p.state !== "joined" && p.role === "callee");
  const size = wall ? "xl" : "lg";
  const waiting = rest.length > 0;

  return (
    <>
      <Band aside={<CallTimer running label="通話の長さ" />}>
        <BandIcon>
          <PhoneIcon className="size-6 shrink-0" />
        </BandIcon>
        <h2 id={titleId} className="min-w-0 text-xl leading-tight lg:text-2xl">
          {joined.length > 0 ? `${namesOf(joined).join("・")}と通話中` : "通話中"}
        </h2>
      </Band>
      <Stage className="gap-3">
        <MediaNotices media={media} session={view.session} auto={view.auto} />
        <div
          className={cx(
            "grid min-h-64 flex-1 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_18rem] lg:grid-rows-[auto_minmax(0,1fr)] lg:gap-x-5",
            waiting ? "grid-rows-[auto_minmax(0,1fr)]" : "grid-rows-1",
          )}
        >
          <div
            className={cx(
              "col-start-1 grid min-h-0 auto-rows-fr gap-3 lg:row-span-2 lg:row-start-1",
              waiting ? "row-start-2" : "row-start-1",
              gridOf(joined.length),
            )}
          >
            {joined.length === 0 && (
              <div className="flex items-center justify-center rounded-lg bg-surface p-6 text-center text-ink-soft">
                ほかの人は、いません。
              </div>
            )}
            {joined.map((participant) => (
              <RemoteTile
                key={participant.id}
                participant={participant}
                remote={media.remotes.find((remote) => remote.id === participant.id)}
              />
            ))}
          </div>
          <SelfTile
            media={media}
            className={cx(
              "relative z-10 col-start-1 m-3 aspect-[4/3] w-28 self-end justify-self-end sm:w-44",
              "lg:col-start-2 lg:row-start-1 lg:m-0 lg:w-full lg:self-start",
              waiting ? "row-start-2" : "row-start-1",
            )}
          />
          {waiting && (
            <div className="col-start-1 row-start-1 lg:col-start-2 lg:row-start-2 lg:self-start">
              <Party call={view.call} self={view.self} only={rest} />
            </div>
          )}
        </div>
      </Stage>
      <RemoteAudio media={media} />
      <Dock>
        <InputToggles media={media} session={view.session} size={size} />
        <Button variant="hangup" size={size} className="sm:min-w-56" onClick={hangUp}>
          <PhoneDownIcon className={ICON[size]} />
          切る
        </Button>
      </Dock>
    </>
  );
}

/** 放送している（かけた側）。帯が灯りの色になり、流している自分の映像と、聞いている部屋（名札の灯り）を出す。 */
function Broadcasting({ view, titleId, wall }: { view: Live; titleId: string; wall: boolean }) {
  const { hangUp } = useCallActions();
  const media = useMedia(view.session);
  const size = wall ? "xl" : "lg";
  const started = view.call.status !== "ringing";
  return (
    <>
      <Band tone="lamp" aside={<CallTimer running={started} label="放送の長さ" />}>
        <OnAir />
        <h2 id={titleId} className="min-w-0 text-xl leading-tight lg:text-2xl">
          {started ? "放送しています" : "放送を始めています"}
        </h2>
      </Band>
      <Stage className="gap-3">
        <MediaNotices media={media} session={view.session} auto={false} />
        <div className="flex min-h-64 flex-1 flex-col gap-4 lg:flex-row lg:gap-5">
          <SelfTile media={media} className="relative min-h-56 flex-1" large onAir />
          <section
            className={cx(CARD, "flex flex-col overflow-hidden lg:w-80 lg:shrink-0 lg:self-start")}
          >
            <h3 className="flex min-h-13 items-center bg-navy px-5 font-display text-lg font-extrabold text-on-navy">
              放送の届け先
            </h3>
            <div className="p-3">
              <Party call={view.call} self={view.self} />
            </div>
          </section>
        </div>
      </Stage>
      <Dock>
        <InputToggles media={media} session={view.session} size={size} />
        <Button variant="hangup" size={size} className="sm:min-w-56" onClick={hangUp}>
          <PhoneDownIcon className={ICON[size]} />
          放送を終える
        </Button>
      </Dock>
    </>
  );
}

/** 放送を受けている。ひとりでに流れるので、放送中であることと、こちらからは何も送っていないことを、はっきり出す。 */
function Listening({ view, titleId, wall }: { view: Live; titleId: string; wall: boolean }) {
  const { hangUp } = useCallActions();
  const media = useMedia(view.session);
  const caller = callerOf(view.call);
  const remote = media.remotes.find((r) => r.id === caller?.id);
  const size = wall ? "xl" : "lg";
  return (
    <>
      <Band tone="lamp" aside={<CallTimer running label="放送の長さ" />}>
        <OnAir />
        <h2 id={titleId} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
          <Who participant={caller} small />
          <span className="text-xl leading-tight lg:text-2xl">からの放送です</span>
        </h2>
      </Band>
      <Stage className="gap-3">
        <MediaNotices media={media} session={view.session} auto={false} />
        <div className="flex min-h-64 flex-1">
          {caller && (
            <RemoteTile participant={caller} remote={remote} className="flex-1" hideName />
          )}
        </div>
      </Stage>
      <RemoteAudio media={media} />
      <Dock>
        <div className="flex flex-1 items-center gap-3 sm:gap-4">
          <span
            aria-hidden="true"
            className="flex shrink-0 items-center gap-1 rounded-full bg-well px-3 py-2 text-ink-soft"
          >
            <CameraIcon off className="size-6 shrink-0" />
            <MicIcon off className="size-6 shrink-0" />
          </span>
          <p className="text-ink-soft sm:text-lg">
            この端末のカメラとマイクは、使っていません。こちらの様子は、相手に届きません。
          </p>
        </div>
        <Button variant="hangup" size={size} onClick={hangUp}>
          <PhoneDownIcon className={ICON[size]} />
          聞くのをやめる
        </Button>
      </Dock>
    </>
  );
}

/** 終わった知らせ。少しすると、ひとりでに消える（下の棒が、消えるまでの時間）。 */
function Ended({ view, titleId }: { view: Extract<Shown, { screen: "ended" }>; titleId: string }) {
  const { dismissNote } = useCallActions();
  const danger = view.note.tone === "danger";
  return (
    <Stage className="items-center justify-center">
      <div
        className={cx(
          CARD,
          "relative flex w-full max-w-2xl animate-pop flex-col items-center gap-6 overflow-hidden px-6 pt-9 pb-10 text-center sm:px-10",
          danger && "border-danger/40",
        )}
      >
        <span
          aria-hidden="true"
          className={cx(
            "flex size-20 items-center justify-center rounded-full",
            danger ? "bg-danger-wash text-danger" : "bg-well text-ink-soft",
          )}
        >
          {danger ? <AlertIcon className="size-10" /> : <PhoneDownIcon className="size-10" />}
        </span>
        <h2
          id={titleId}
          role={danger ? "alert" : "status"}
          className="max-w-[22em] font-display text-2xl font-extrabold lg:text-3xl"
        >
          {view.note.text}
        </h2>
        <Button size="lg" onClick={dismissNote}>
          閉じる
        </Button>
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 block h-1.5 bg-well">
          <span
            className="call-fuse block h-full bg-line-strong"
            style={{ animationDuration: `${NOTE_MS}ms` }}
          />
        </span>
      </div>
    </Stage>
  );
}

function gridOf(count: number): string {
  if (count <= 1) return "grid-cols-1";
  if (count === 2) return "grid-cols-1 landscape:grid-cols-2";
  if (count <= 4) return "grid-cols-2";
  return "grid-cols-2 landscape:grid-cols-3";
}
