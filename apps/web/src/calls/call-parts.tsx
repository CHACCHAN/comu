// 通話の画面（CallLayer）の部品。帯・下の帯・相手の様子・映像の枠・マイクとカメラ・知らせ。
import type { Call, CallParticipant } from "@comu/shared";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "../ui/Button";
import { CARD } from "../ui/Card";
import { cx } from "../ui/cx";
import { AlertIcon, CameraIcon, MegaphoneIcon, MicIcon, SpeakerIcon } from "../ui/icons";
import { Roll, Swap } from "../ui/motion";
import { Plate, type PlateLamp } from "../ui/Plate";
import { Spinner } from "../ui/Spinner";
import { Dish } from "./call-pictures";
import type { Attachable, InputState, MediaSession, MediaSnapshot, RemoteMedia } from "./media";

export const ICON = { lg: "size-7 shrink-0", xl: "size-9 shrink-0" } as const;

export function callerOf(call: Call): CallParticipant | undefined {
  return call.participants.find((p) => p.role === "caller");
}

/** 部屋の名前（無ければ、人や端末の名前）。同じ部屋は、まとめる。 */
export function namesOf(participants: CallParticipant[]): string[] {
  return [...new Set(participants.map((p) => p.roomName ?? p.name))];
}

// --- 画面の 3 つの段（帯・中身・下の帯） ---

/**
 * 上の帯。いま何が起きているか（呼び出し・通話中・放送中）と、時間。画面の上に付いたまま。
 * 紺は通話、灯りの色は放送（ひとりでに流れる物は、離れていても色で分かるようにする）。
 */
export function Band({
  tone = "navy",
  aside,
  fuse,
  children,
}: {
  tone?: "navy" | "lamp";
  /** 右に置く、時間（残り・通話の長さ）。 */
  aside?: ReactNode;
  /** 渡すと、帯の下の縁で、呼び出しの残り時間の棒が縮んでいく。 */
  fuse?: Call;
  children: ReactNode;
}) {
  return (
    <header
      className={cx(
        "call-band sticky top-0 z-20 shrink-0 pt-[env(safe-area-inset-top)]",
        tone === "navy" ? "bg-navy text-on-navy" : "bg-lamp text-on-lamp",
      )}
    >
      <div className="page-gutter mx-auto flex min-h-bar w-full max-w-[100rem] items-center gap-x-4 py-2 font-display font-extrabold">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1.5">
          {children}
        </div>
        {aside}
      </div>
      {fuse && <Fuse key={fuse.id} from={fuse.createdAt} until={fuse.ringUntil} />}
    </header>
  );
}

/** 帯の左に出す、場面の名前（印と短い言葉）。 */
export function BandLabel({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-center gap-3 text-xl leading-tight lg:text-2xl">
      <BandIcon>{icon}</BandIcon>
      {children}
    </p>
  );
}

/** 帯の左の、丸い印。 */
export function BandIcon({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-on-navy/15"
    >
      {children}
    </span>
  );
}

/** 中身。帯と下の帯の間の、残りの高さを全部使う。場面が変わった時は、短く寄ってくる。 */
export function Stage({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cx(
        "call-scene page-gutter mx-auto flex w-full max-w-[100rem] flex-1 flex-col py-4 sm:py-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** 下の帯。押す所を並べる。画面の下に付いたまま。スマホでは縦に積み、「切る」をいちばん下にする。 */
export function Dock({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <footer className="call-dock sticky bottom-0 z-20 shrink-0 border-line border-t-[0.09rem] bg-surface pb-[env(safe-area-inset-bottom)]">
      <div
        className={cx(
          "page-gutter mx-auto flex w-full max-w-[100rem] flex-col gap-3 pt-3 pb-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:pt-4 sm:pb-3",
          className,
        )}
      >
        {children}
      </div>
    </footer>
  );
}

// --- 時間 ---

/** いまの時刻を、`everyMs` ごとに返す。 */
function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

/** 呼び出しの残り（ミリ秒）と、呼び出しの全体の長さ。端末の時計がずれていても、全体の長さより長くはしない。 */
function ringLeft(from: string, until: string, now: number): { left: number; total: number } {
  const end = Date.parse(until);
  const total = Math.max(1_000, end - Date.parse(from));
  return { left: Math.min(total, Math.max(0, end - now)), total };
}

/** 呼び出しが、あと何秒で終わるか。数字は、動きを待たずに変わる（めくれる動きは、飾り）。 */
export function RingCountdown({ call }: { call: Call }) {
  const now = useNow(250);
  const seconds = Math.ceil(ringLeft(call.createdAt, call.ringUntil, now).left / 1_000);
  if (seconds <= 0) return null;
  return (
    <p className="flex shrink-0 items-baseline gap-1.5 whitespace-nowrap text-base lg:text-lg">
      <span className="sr-only">あと {seconds} 秒で、呼び出しが終わります</span>
      <span aria-hidden="true" className="flex items-baseline gap-1.5">
        あと
        <Roll
          value={String(seconds).padStart(2, "0")}
          className="text-2xl leading-none tabular-nums lg:text-3xl"
        />
        秒
      </span>
    </p>
  );
}

/** 残り時間の棒。出した時の残りから、終わりまで、同じ速さで縮む（1 度決めたら、描き直しても動きをやり直さない）。 */
function Fuse({ from, until }: { from: string; until: string }) {
  const [style] = useState<CSSProperties>(() => {
    const { left, total } = ringLeft(from, until, Date.now());
    return { animationDuration: `${total}ms`, animationDelay: `${left - total}ms` };
  });
  return (
    <span aria-hidden="true" className="block h-1.5 overflow-hidden bg-on-navy/15">
      <span className="call-fuse block h-full bg-lamp" style={style} />
    </span>
  );
}

function clock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1_000));
  const s = String(seconds % 60).padStart(2, "0");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}:${s}`;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${s}`;
}

/**
 * 通話（放送）の長さ。この画面でつながってからの時間を数える（端末の時計がずれていても、0 から進む）。
 * `running` が true になった時から数え始める。
 */
export function CallTimer({ running, label }: { running: boolean; label: string }) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  useEffect(() => {
    if (running) setStartedAt((at) => at ?? Date.now());
  }, [running]);
  const now = useNow(500);
  if (startedAt === null) return null;
  const elapsed = Math.max(0, now - startedAt);
  const seconds = Math.floor(elapsed / 1_000);
  return (
    <p className="flex shrink-0 items-center whitespace-nowrap rounded-full bg-on-navy/15 px-4 py-1.5">
      <span className="sr-only">
        {label} {Math.floor(seconds / 60)} 分 {seconds % 60} 秒
      </span>
      <Roll value={clock(elapsed)} className="text-2xl leading-none tabular-nums lg:text-3xl" />
    </p>
  );
}

// --- 相手 ---

/** 相手。部屋にある端末は部屋の名札で、利用者（ブラウザ）は名前で出す。 */
export function Who({
  participant,
  small = false,
}: {
  participant?: CallParticipant;
  small?: boolean;
}) {
  if (!participant) return null;
  if (participant.roomName) {
    return <Plate size={small ? "lg" : "xl"}>{participant.roomName}</Plate>;
  }
  return (
    <span
      className={cx(
        "font-display font-extrabold",
        small ? "text-xl lg:text-2xl" : "text-3xl lg:text-4xl",
      )}
    >
      {participant.name} さん
    </span>
  );
}

/** 「放送中」の印。スタジオの「ON AIR」の灯りのように、灯りの色の帯の上で、濃い札に灯りの字で出す。 */
export function OnAir() {
  return (
    <p className="flex w-fit shrink-0 items-center gap-2.5 rounded-full bg-on-lamp py-1.5 pr-5 pl-4 text-xl leading-tight text-lamp ring-[0.2rem] ring-on-lamp/25 lg:text-2xl">
      <MegaphoneIcon className="size-7 shrink-0" />
      放送中
      <span aria-hidden="true" className="size-3 animate-blink rounded-full bg-lamp" />
    </p>
  );
}

/** 値が、出した時から 1 度でも変わったか（最初から出ている物は、動かさない）。 */
function useChanged(value: string): boolean {
  const seen = useRef({ value, changed: false });
  if (seen.current.value !== value) seen.current = { value, changed: true };
  return seen.current.changed;
}

const STATE_WORD: Record<Call["kind"], Record<CallParticipant["state"], string>> = {
  call: {
    ringing: "呼び出しています",
    joined: "話しています",
    declined: "いまは出られません",
    missed: "出ませんでした",
    left: "切りました",
  },
  broadcast: {
    ringing: "つないでいます",
    joined: "聞いています",
    declined: "聞いていません",
    missed: "つながりませんでした",
    left: "聞くのをやめました",
  },
};

/** 名札の灯り。入っていれば点き、もういなければ消える。呼び出している間は、どちらでもない。 */
const STATE_LAMP: Record<CallParticipant["state"], PlateLamp> = {
  ringing: "unknown",
  joined: "lit",
  declined: "unlit",
  missed: "unlit",
  left: "unlit",
};

/**
 * 通話の相手（受ける側）と、それぞれの様子。色ではなく、言葉で言う。
 * 様子が変わると、皿が 1 度弾み、名札の灯りが点き（消え）、言葉が入れ替わる。
 *   `rows`   縦に並べる（横の面の中）
 *   `dishes` 皿を大きく並べる（呼び出している時）
 */
export function Party({
  call,
  self,
  only,
  layout = "rows",
}: {
  call: Call;
  self: CallParticipant;
  /** 出す相手を絞る。 */
  only?: CallParticipant[];
  layout?: "rows" | "dishes";
}) {
  const shown = only ?? call.participants.filter((p) => p.role === "callee" && p.id !== self.id);
  return (
    <ul
      aria-label="相手の様子"
      className={cx(
        layout === "rows"
          ? "flex w-full flex-col gap-2"
          : "grid w-full grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]",
      )}
    >
      {shown.map((participant) => (
        <PartyRow
          key={participant.id}
          kind={call.kind}
          participant={participant}
          layout={layout}
          // 同じ部屋に端末がいくつもある時は、端末の名前でも見分けられるようにする
          showDevice={shown.some((p) => p.id !== participant.id && p.roomId === participant.roomId)}
        />
      ))}
    </ul>
  );
}

function PartyRow({
  kind,
  participant,
  layout,
  showDevice,
}: {
  kind: Call["kind"];
  participant: CallParticipant;
  layout: "rows" | "dishes";
  showDevice: boolean;
}) {
  const { state } = participant;
  const changed = useChanged(state);
  const gone = state === "declined" || state === "missed" || state === "left";
  return (
    <li
      className={cx(
        layout === "rows"
          ? "flex items-center gap-3 rounded-md bg-well px-3 py-2"
          : cx(CARD, "flex flex-col items-center gap-2 px-3 py-4 text-center"),
      )}
    >
      {/* 様子が変わるたびに作り直して（key）、1 度だけ弾ませる */}
      <span key={state} className={cx("inline-flex shrink-0", changed && "call-bump")}>
        <Dish
          room={participant.roomName}
          roomId={participant.roomId}
          size={layout === "rows" ? "sm" : "md"}
          lit={state === "joined"}
          dim={gone}
        />
      </span>
      <span
        className={cx(
          "flex min-w-0 flex-col gap-0.5",
          layout === "rows" ? "items-start" : "items-center",
        )}
      >
        {participant.roomName ? (
          <Plate lamp={STATE_LAMP[state]}>{participant.roomName}</Plate>
        ) : (
          <span className="font-display font-extrabold">{participant.name}</span>
        )}
        {showDevice && <span className="text-sm leading-snug">{participant.name}</span>}
        <span
          className={cx(
            "text-sm leading-snug",
            state === "joined" ? "font-bold text-ink" : "text-ink-soft",
          )}
        >
          <Swap id={state}>{STATE_WORD[kind][state]}</Swap>
        </span>
      </span>
    </li>
  );
}

// --- 映像 ---

/** 映像を出す。映像そのものは、LiveKit が `<video>` につなぐ。映像の要素そのものは、動かさない（枠だけを動かす）。 */
function Video({
  track,
  label,
  mirrored = false,
}: {
  track: Attachable;
  label: string;
  mirrored?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);
  return (
    <video
      ref={ref}
      aria-label={label}
      autoPlay
      playsInline
      muted
      className={cx("absolute inset-0 size-full object-cover", mirrored && "-scale-x-100")}
    />
  );
}

/** 相手の声。映像とは別に出す（映像が無くても、声は聞こえる）。 */
export function RemoteAudio({ media }: { media: MediaSnapshot }) {
  return (
    <>
      {media.remotes.map(
        (remote) => remote.audio && <AudioOut key={remote.id} track={remote.audio} />,
      )}
    </>
  );
}

function AudioOut({ track }: { track: Attachable }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);
  // biome-ignore lint/a11y/useMediaCaption: 生の通話なので、字幕は付けられない
  return <audio ref={ref} autoPlay />;
}

/** 映像の枠。写真立てのように、白い縁と、下の厚みを付ける。 */
const TILE = "overflow-hidden rounded-lg border-[0.3rem] bg-well shadow-ledge";

/** 映像の上に載せる、短い言葉。 */
function Chip({ children, lamp = false }: { children: ReactNode; lamp?: boolean }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold leading-snug",
        lamp ? "bg-lamp text-on-lamp" : "bg-plate/85 text-on-plate",
      )}
    >
      {children}
    </span>
  );
}

/** 声が出ている印（3 本の棒が、のびちぢみする）。飾り。 */
function VoiceBars({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cx("call-voice", className)}>
      <i />
      <i />
      <i />
    </span>
  );
}

/** 声が出ている間だけ、映像の枠の内側に、灯りの色の縁を出す。 */
function SpeakingRing({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "pointer-events-none absolute inset-0 rounded-[inherit] ring-[0.35rem] ring-lamp ring-inset transition-opacity duration-200",
        on ? "opacity-100" : "opacity-0",
      )}
    />
  );
}

/** 相手 1 人の映像。カメラやマイクが入っていない時は、そのことを言葉で出す。声が出ている間は、枠が灯りの色になる。 */
export function RemoteTile({
  participant,
  remote,
  className,
  hideName = false,
}: {
  participant: CallParticipant;
  remote: RemoteMedia | undefined;
  className?: string;
  /** 名前を、画面の上で別に出している時。 */
  hideName?: boolean;
}) {
  const name = participant.roomName ?? participant.name;
  const speaking = remote?.speaking === true;
  return (
    <figure
      aria-label={name}
      className={cx(TILE, "relative min-h-40 animate-pop border-surface", className)}
    >
      {remote?.video ? (
        <Video track={remote.video} label={`${name}の映像`} />
      ) : (
        // 映像が無い間は、部屋の皿を代わりに出す
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 pt-14 text-center">
          <Dish
            room={participant.roomName}
            roomId={participant.roomId}
            lit={remote !== undefined}
          />
          <p className="flex items-center gap-2.5 text-lg text-ink-soft">
            {remote === undefined ? (
              <>
                <Spinner />
                つないでいます
              </>
            ) : (
              <>
                <CameraIcon off className="size-7 shrink-0" />
                カメラは入っていません
              </>
            )}
          </p>
        </div>
      )}
      <SpeakingRing on={speaking} />
      {!hideName && (
        <figcaption className="absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-2">
          {participant.roomName ? (
            <Plate size="lg" className="shadow-raised">
              {participant.roomName}
            </Plate>
          ) : (
            <Chip>{participant.name} さん</Chip>
          )}
        </figcaption>
      )}
      {speaking && (
        <span className="absolute top-3 right-3 flex size-10 animate-pop items-center justify-center rounded-full bg-lamp text-lg text-on-lamp shadow-raised">
          <VoiceBars />
        </span>
      )}
      {remote !== undefined && !remote.micOn && (
        <p className="absolute bottom-3 left-3">
          <Chip>
            <MicIcon off className="size-4 shrink-0" />
            マイクは入っていません
          </Chip>
        </p>
      )}
    </figure>
  );
}

const INPUT_WORD: Record<InputState, string> = {
  starting: "入れています",
  on: "入",
  off: "切",
  unavailable: "使えません",
};

/** 自分の映り方。カメラとマイクが入っているかを、いつも言葉で出す。 */
export function SelfTile({
  media,
  className,
  large = false,
  onAir = false,
}: {
  media: MediaSnapshot;
  className?: string;
  large?: boolean;
  /** 放送で流している映像（枠を、灯りの色にする）。 */
  onAir?: boolean;
}) {
  return (
    <figure
      aria-label="こちら"
      // 置き方（relative か absolute か）は、呼ぶ側が決める
      className={cx(TILE, onAir ? "border-lamp" : "border-surface", className)}
    >
      {media.preview ? (
        <Video track={media.preview} label="こちらの映像" mirrored />
      ) : (
        <p
          className={cx(
            "absolute inset-0 flex items-center justify-center p-3 text-center text-ink-soft",
            large ? "text-lg" : "text-sm",
          )}
        >
          {media.camera === "starting" || media.link === "connecting" ? (
            <Spinner />
          ) : (
            <CameraIcon off className={large ? "size-9" : "size-6"} />
          )}
        </p>
      )}
      <figcaption className="absolute top-2 left-2">
        <Chip lamp>
          こちら
          {media.speaking && <VoiceBars />}
        </Chip>
      </figcaption>
      {media.canPublish && (
        <p
          className={cx(
            "absolute right-2 bottom-2 left-2 flex flex-wrap gap-1.5",
            !large && "max-sm:hidden",
          )}
        >
          <Chip>マイク {INPUT_WORD[media.mic]}</Chip>
          <Chip>カメラ {INPUT_WORD[media.camera]}</Chip>
        </p>
      )}
    </figure>
  );
}

// --- 押す所 ---

/** マイクとカメラの、入れる・切る。押すと何が起きるかを、ボタンに書く。 */
export function InputToggles({
  media,
  session,
  size,
}: {
  media: MediaSnapshot;
  session: MediaSession;
  size: "lg" | "xl";
}) {
  if (!media.canPublish) return null;
  return (
    <div className="grid grid-cols-2 gap-3 sm:flex">
      <InputToggle
        state={media.mic}
        ready={media.link !== "connecting"}
        size={size}
        name="マイク"
        icon={(off) => <MicIcon off={off} className={ICON[size]} />}
        onChange={(on) => void session.setMic(on)}
      />
      <InputToggle
        state={media.camera}
        ready={media.link !== "connecting"}
        size={size}
        name="カメラ"
        icon={(off) => <CameraIcon off={off} className={ICON[size]} />}
        onChange={(on) => void session.setCamera(on)}
      />
    </div>
  );
}

function InputToggle({
  state,
  ready,
  size,
  name,
  icon,
  onChange,
}: {
  state: InputState;
  ready: boolean;
  size: "lg" | "xl";
  name: string;
  icon: (off: boolean) => ReactNode;
  onChange: (on: boolean) => void;
}) {
  const on = state === "on";
  const off = state === "off" || state === "unavailable";
  return (
    <Button
      // 切れている時は、灯りの色で気づけるようにする（言葉でも言う）
      variant={off ? "lamp" : "secondary"}
      size={size}
      disabled={!ready || state === "starting"}
      className={size === "xl" ? "px-7" : "px-5 max-sm:px-3 max-sm:text-base"}
      onClick={() => onChange(!on)}
    >
      {/* 入り切りが変わった時に、印が跳ねて入れ替わる */}
      <span key={String(off)} className="inline-flex animate-pop">
        {icon(off)}
      </span>
      {on ? `${name}を切る` : `${name}を入れる`}
    </Button>
  );
}

// --- 知らせ ---

/**
 * 人が出るのを待たずに、ひとりでに出た時の知らせ。カメラとマイクが入ることを、見落とせない大きさで出し続ける
 * （静かに見るだけ、はできない決まり）。出た時に、光の輪が 3 回広がる。
 */
export function AutoAnswered() {
  return (
    <p
      role="status"
      className="relative flex w-full animate-pop items-center gap-4 rounded-lg bg-lamp px-4 py-3 text-on-lamp shadow-ledge sm:px-5"
    >
      <span aria-hidden="true" className="call-flash" />
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center gap-1 rounded-full bg-on-lamp px-3.5 py-2.5 text-lamp"
      >
        <CameraIcon className="size-7 shrink-0" />
        <MicIcon className="size-7 shrink-0" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-display text-xl font-extrabold leading-snug lg:text-2xl">
          呼び出しに、自動で出ました。
        </span>
        <span className="font-bold leading-snug lg:text-lg">
          この端末のカメラとマイクが入ります。
        </span>
      </span>
    </p>
  );
}

const NOTICE =
  "flex w-fit max-w-full animate-pop items-center gap-3 rounded-md border-[0.09rem] border-lamp bg-lamp-wash px-4 py-2.5 font-bold";

/** 通話の途中で、知っておいてほしいこと（つなぎ直している・音が出せない・カメラやマイクが使えない）。 */
export function MediaNotices({
  media,
  session,
  auto,
}: {
  media: MediaSnapshot;
  session: MediaSession;
  auto: boolean;
}) {
  const noMic = media.canPublish && media.mic === "unavailable";
  const noCamera = media.canPublish && media.camera === "unavailable";
  const shown = auto || media.link === "reconnecting" || media.audioBlocked || noMic || noCamera;
  if (!shown) return null;
  return (
    <div className="flex flex-col items-start gap-2">
      {auto && <AutoAnswered />}
      {media.link === "reconnecting" && (
        <p role="status" className={NOTICE}>
          <Spinner />
          接続が不安定です。つなぎ直しています。
        </p>
      )}
      {media.audioBlocked && (
        <p className={cx(NOTICE, "flex-wrap gap-y-2 py-2 pr-2")}>
          音が止まっています。
          <Button variant="primary" onClick={() => void session.startAudio()}>
            <SpeakerIcon />
            音を出す
          </Button>
        </p>
      )}
      {(noMic || noCamera) && (
        <p role="status" className={NOTICE}>
          <AlertIcon className="size-6 shrink-0" />
          {noMic && noCamera
            ? "カメラとマイクが使えません。見ることと聞くことは、できます。"
            : noMic
              ? "マイクが使えません。こちらの声は、相手に届きません。"
              : "カメラが使えません。こちらの映像は、相手に届きません。"}
        </p>
      )}
    </div>
  );
}
